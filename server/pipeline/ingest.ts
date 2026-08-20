import type { DB } from "../db/client.ts";
import type { SourceAdapter } from "../sources/types.ts";
import { id, nowIso, hashContent, stableId } from "../lib/ids.ts";
import {
  normalizeBusinessName,
  normalizeDomain,
  formatPhone,
} from "../lib/normalize.ts";
import { qualityOf } from "../lib/quality.ts";
import { findCandidates, type OrgRow } from "../lib/dedup.ts";
import { getAI } from "../ai/provider.ts";
import { log } from "../lib/logger.ts";

export type RunStats = {
  runId: string;
  discovered: number;
  created: number;
  updated: number;
  unchanged: number;
  duplicates: number;
  invalid: number;
  errors: number;
};

function canonical(fields: Record<string, unknown>) {
  return {
    business_name: fields.business_name,
    website: fields.website,
    phone: fields.phone,
    email: fields.email,
    city: fields.city,
    state: fields.state,
    services: fields.services,
    type: fields.type,
  };
}

export async function ingestFromAdapter(
  db: DB,
  adapter: SourceAdapter,
  jobKind: string,
): Promise<RunStats> {
  const runId = id("run");
  const started = nowIso();
  db.prepare(
    `INSERT INTO crawl_runs (id, source_id, job_kind, status, started_at, attempt)
     VALUES (?, ?, ?, 'running', ?, 1)`,
  ).run(runId, adapter.id, jobKind, started);

  const stats: RunStats = {
    runId,
    discovered: 0,
    created: 0,
    updated: 0,
    unchanged: 0,
    duplicates: 0,
    invalid: 0,
    errors: 0,
  };
  const t0 = Date.now();

  try {
    const ids = await adapter.discover();
    const raw = await adapter.fetch(ids);
    const parsed = adapter.normalize(adapter.parse(raw));
    stats.discovered = parsed.length;
    const ai = getAI();

    const insertOrg = db.prepare(`
      INSERT INTO organizations (
        id, type, business_name, normalized_business_name, website, normalized_domain,
        phone, normalized_phone, email, description, city, state, country, venue_type,
        capacity, services, source, source_url, content_hash, quality_score, status,
        first_seen_at, last_seen_at, last_changed_at, created_at, updated_at
      ) VALUES (
        @id, @type, @business_name, @normalized_business_name, @website, @normalized_domain,
        @phone, @normalized_phone, @email, @description, @city, @state, @country, @venue_type,
        @capacity, @services, @source, @source_url, @content_hash, @quality_score, 'ACTIVE',
        @ts, @ts, @ts, @ts, @ts
      )
    `);

    const insertContact = db.prepare(
      `INSERT OR IGNORE INTO contacts (id, full_name, role, email, phone, created_at) VALUES (?, ?, ?, ?, ?, ?)`,
    );
    const linkContact = db.prepare(
      `INSERT OR IGNORE INTO organization_contacts (organization_id, contact_id, is_primary) VALUES (?, ?, 1)`,
    );
    const insertLoc = db.prepare(
      `INSERT OR IGNORE INTO locations (id, address_line, city, state, country, postal_code, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)`,
    );
    const linkLoc = db.prepare(
      `INSERT OR IGNORE INTO organization_locations (organization_id, location_id, is_primary) VALUES (?, ?, 1)`,
    );
    const insertSrcRec = db.prepare(
      `INSERT INTO source_records (id, source_id, external_id, organization_id, payload_json, fetched_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
    );
    const insertHist = db.prepare(
      `INSERT INTO change_history (id, organization_id, run_id, change_type, field, old_value, new_value, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    );

    const findByExternal = db.prepare(
      `SELECT organization_id FROM source_records WHERE source_id = ? AND external_id = ? ORDER BY fetched_at DESC LIMIT 1`,
    );
    const getOrg = db.prepare(`SELECT * FROM organizations WHERE id = ?`);

    for (const rec of parsed) {
      try {
        if (!rec.businessName || rec.businessName.trim().length < 2) {
          stats.invalid++;
          continue;
        }

        let type = rec.typeHint || "OTHER";
        if (type === "OTHER") {
          const c = await ai.classify({
            name: rec.businessName,
            description: rec.description,
            services: rec.services,
          });
          type = c.type;
        }

        const nName = normalizeBusinessName(rec.businessName);
        const domain = normalizeDomain(rec.website);
        const q = qualityOf({
          business_name: rec.businessName,
          website: rec.website,
          phone: rec.phone,
          email: rec.email,
          city: rec.city,
          type,
        });
        const services = JSON.stringify(rec.services || []);
        const ts = nowIso();
        const fields = {
          business_name: rec.businessName,
          website: rec.website,
          phone: rec.phone,
          email: rec.email,
          city: rec.city,
          state: rec.state,
          services,
          type,
        };
        const contentHash = hashContent(canonical(fields));

        const prev = findByExternal.get(adapter.id, rec.externalId) as
          | { organization_id: string }
          | undefined;
        const existing = prev
          ? (getOrg.get(prev.organization_id) as
              | Record<string, unknown>
              | undefined)
          : undefined;

        let orgId: string;

        if (!existing) {
          orgId = stableId(
            "org",
            domain || nName,
            rec.city || "",
            rec.externalId,
          );
          insertOrg.run({
            id: orgId,
            type,
            business_name: rec.businessName,
            normalized_business_name: nName,
            website: rec.website,
            normalized_domain: domain,
            phone: formatPhone(rec.phone),
            normalized_phone: rec.phone,
            email: rec.email,
            description: rec.description,
            city: rec.city,
            state: rec.state,
            country: rec.country || "US",
            venue_type: rec.venueType,
            capacity: rec.capacity,
            services,
            source: adapter.id,
            source_url: rec.sourceUrl,
            content_hash: contentHash,
            quality_score: q.score,
            ts,
          });
          insertHist.run(
            id("chg"),
            orgId,
            runId,
            "NEW",
            null,
            null,
            rec.businessName,
            ts,
          );
          stats.created++;
        } else {
          orgId = existing.id as string;
          if (existing.content_hash === contentHash) {
            db.prepare(
              `UPDATE organizations SET last_seen_at = ?, updated_at = ? WHERE id = ?`,
            ).run(ts, ts, orgId);
            insertHist.run(
              id("chg"),
              orgId,
              runId,
              "UNCHANGED",
              null,
              null,
              null,
              ts,
            );
            stats.unchanged++;
          } else {
            const tracked: Array<keyof typeof fields> = [
              "business_name",
              "website",
              "phone",
              "email",
              "city",
              "state",
              "services",
              "type",
            ];
            for (const field of tracked) {
              const ov = String(existing[field] ?? "");
              const nv = String(fields[field] ?? "");
              if (ov !== nv) {
                insertHist.run(
                  id("chg"),
                  orgId,
                  runId,
                  "UPDATED",
                  field,
                  ov,
                  nv,
                  ts,
                );
              }
            }
            db.prepare(
              `UPDATE organizations SET
                type=@type, business_name=@business_name, normalized_business_name=@normalized_business_name,
                website=@website, normalized_domain=@normalized_domain, phone=@phone, normalized_phone=@normalized_phone,
                email=@email, description=@description, city=@city, state=@state, country=@country,
                venue_type=@venue_type, capacity=@capacity, services=@services, source=@source, source_url=@source_url,
                content_hash=@content_hash, quality_score=@quality_score, last_seen_at=@ts, last_changed_at=@ts, updated_at=@ts
               WHERE id=@id`,
            ).run({
              id: orgId,
              type,
              business_name: rec.businessName,
              normalized_business_name: nName,
              website: rec.website,
              normalized_domain: domain,
              phone: formatPhone(rec.phone),
              normalized_phone: rec.phone,
              email: rec.email,
              description: rec.description,
              city: rec.city,
              state: rec.state,
              country: rec.country || "US",
              venue_type: rec.venueType,
              capacity: rec.capacity,
              services,
              source: adapter.id,
              source_url: rec.sourceUrl,
              content_hash: contentHash,
              quality_score: q.score,
              ts,
            });
            stats.updated++;
          }
        }

        if (rec.contactName) {
          const cid = stableId("ct", orgId, rec.contactName);
          insertContact.run(
            cid,
            rec.contactName,
            "Public contact",
            rec.email,
            rec.phone,
            ts,
          );
          linkContact.run(orgId, cid);
        }
        if (rec.city) {
          const lid = stableId("loc", orgId, rec.city, rec.state || "");
          insertLoc.run(
            lid,
            rec.address || null,
            rec.city,
            rec.state,
            rec.country || "US",
            null,
            ts,
          );
          linkLoc.run(orgId, lid);
        }
        insertSrcRec.run(
          id("sr"),
          adapter.id,
          rec.externalId,
          orgId,
          JSON.stringify(rec),
          ts,
        );
      } catch (err) {
        stats.errors++;
        log("error", "record ingest failed", {
          event: "source.failure",
          source: adapter.id,
          error: String(err),
        });
      }
    }

    const orgs = db
      .prepare(`SELECT * FROM organizations WHERE status = 'ACTIVE'`)
      .all() as OrgRow[];
    const matches = findCandidates(orgs);
    const insertDup = db.prepare(
      `INSERT OR IGNORE INTO dedup_candidates (id, org_a_id, org_b_id, confidence, reasons_json, status, created_at)
       VALUES (?, ?, ?, ?, ?, 'open', ?)`,
    );
    for (const m of matches) {
      const dupId = stableId("dup", m.a, m.b);
      const exists = db
        .prepare(`SELECT id FROM dedup_candidates WHERE id = ?`)
        .get(dupId);
      if (!exists) {
        insertDup.run(
          dupId,
          m.a,
          m.b,
          m.confidence,
          JSON.stringify(m.reasons),
          nowIso(),
        );
      }
    }
    const dupCount = db
      .prepare(
        `SELECT COUNT(*) as c FROM dedup_candidates WHERE status IN ('open','later')`,
      )
      .get() as { c: number };
    stats.duplicates = dupCount.c;

    db.prepare(
      `UPDATE crawl_runs SET status='completed', completed_at=?, records_discovered=?, records_created=?,
       records_updated=?, records_unchanged=?, duplicates_found=?, invalid_count=?, error_count=? WHERE id=?`,
    ).run(
      nowIso(),
      stats.discovered,
      stats.created,
      stats.updated,
      stats.unchanged,
      stats.duplicates,
      stats.invalid,
      stats.errors,
      runId,
    );

    log("info", "import complete", {
      event: "import.complete",
      source: adapter.id,
      durationMs: Date.now() - t0,
      ...stats,
    });
    return stats;
  } catch (err) {
    db.prepare(
      `UPDATE crawl_runs SET status='failed', completed_at=?, last_error=? WHERE id=?`,
    ).run(nowIso(), String(err), runId);
    log("error", "import failed", {
      event: "source.failure",
      source: adapter.id,
      error: String(err),
    });
    throw err;
  }
}

export async function withRetries<T>(
  fn: () => Promise<T>,
  job: string,
): Promise<T> {
  let last: unknown;
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      return await fn();
    } catch (err) {
      last = err;
      log("warn", "job retry", {
        event: "job.retry",
        job,
        attempt,
        error: String(err),
      });
      await new Promise((r) => setTimeout(r, 200 * 4 ** (attempt - 1)));
    }
  }
  throw last;
}

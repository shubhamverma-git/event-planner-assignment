import express from "express";
import cors from "cors";
import { openDb } from "./db/client.ts";
import { nowIso, id } from "./lib/ids.ts";
import { log } from "./lib/logger.ts";
import { qualityOf } from "./lib/quality.ts";
import { getAI, parseSearchDeterministic } from "./ai/provider.ts";
import { mockCrm } from "./crm/mock.ts";
import {
  CSVAdapter,
  MockPartySlateAdapter,
  PartySlateAuthorizedAdapter,
} from "./sources/adapters.ts";
import { ingestFromAdapter, withRetries } from "./pipeline/ingest.ts";
import type { RawRecord } from "./sources/types.ts";

const db = openDb();
const PORT = Number(process.env.PORT || 8787);

function ensureSources() {
  const rows = [
    [
      "mock_partyslate",
      "Mock PartySlate (synthetic)",
      "mock",
      1,
      "Synthetic fixture — not live scrape",
    ],
    [
      "partyslate_authorized",
      "PartySlate authorized API",
      "authorized_api",
      0,
      "Requires contract",
    ],
    ["csv", "Operator CSV", "csv", 1, "Operator-owned upload"],
    ["future", "Future licensed feed", "future", 0, "Placeholder"],
  ];
  const ins = db.prepare(
    `INSERT OR IGNORE INTO sources (id, name, kind, authorized, basis, created_at) VALUES (?, ?, ?, ?, ?, ?)`,
  );
  for (const r of rows) ins.run(...r, nowIso());
  const jobs = [
    ["daily", "Incremental updates", "daily"],
    ["weekly", "Refresh existing records", "weekly"],
    ["monthly", "Deep reconciliation", "monthly"],
  ];
  const jins = db.prepare(
    `INSERT OR IGNORE INTO job_schedule (id, name, cadence, next_run_at, enabled) VALUES (?, ?, ?, ?, 1)`,
  );
  const plus = (h: number) => new Date(Date.now() + h * 3600_000).toISOString();
  jins.run("daily", jobs[0][1], "daily", plus(24));
  jins.run("weekly", jobs[1][1], "weekly", plus(24 * 7));
  jins.run("monthly", jobs[2][1], "monthly", plus(24 * 30));
}

function seedIfEmpty() {
  const n = db.prepare(`SELECT COUNT(*) as c FROM organizations`).get() as {
    c: number;
  };
  if (n.c > 0) return;
  log("info", "seeding mock PartySlate catalog", {
    event: "import.start",
    source: "mock_partyslate",
  });
  return ingestFromAdapter(db, new MockPartySlateAdapter(), "seed");
}

function orgView(row: Record<string, unknown>): Record<string, unknown> {
  const services = row.services ? JSON.parse(String(row.services)) : [];
  const q = qualityOf({
    business_name: row.business_name as string,
    website: row.website as string,
    phone: row.phone as string,
    email: row.email as string,
    city: row.city as string,
    type: row.type as string,
  });
  const contact = db
    .prepare(
      `SELECT c.full_name FROM contacts c
       JOIN organization_contacts oc ON oc.contact_id = c.id
       WHERE oc.organization_id = ? LIMIT 1`,
    )
    .get(row.id) as { full_name?: string } | undefined;
  const crm = db
    .prepare(
      `SELECT * FROM crm_sync_records WHERE organization_id = ? ORDER BY last_sync_at DESC LIMIT 1`,
    )
    .get(row.id);
  return {
    ...row,
    services,
    quality: q,
    contact_name: contact?.full_name || null,
    crm,
  };
}

function csvEscape(v: unknown) {
  const s = v == null ? "" : String(v);
  if (/[",\n]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

function parseCsv(text: string) {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;

  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    const next = text[i + 1];
    if (char === '"') {
      if (quoted && next === '"') {
        field += '"';
        i++;
      } else {
        quoted = !quoted;
      }
    } else if (char === "," && !quoted) {
      row.push(field.trim());
      field = "";
    } else if ((char === "\n" || char === "\r") && !quoted) {
      if (char === "\r" && next === "\n") i++;
      row.push(field.trim());
      if (row.some((value) => value)) rows.push(row);
      row = [];
      field = "";
    } else {
      field += char;
    }
  }
  if (field || row.length) {
    row.push(field.trim());
    if (row.some((value) => value)) rows.push(row);
  }
  if (quoted) throw new Error("CSV contains an unclosed quoted field");
  return rows;
}

function nextRunAt(kind: string, from = Date.now()) {
  const days = kind === "daily" ? 1 : kind === "weekly" ? 7 : 30;
  return new Date(from + days * 864e5).toISOString();
}

const app = express();
app.use(cors());
app.use(express.json({ limit: "2mb" }));

app.get("/api/health", (_req, res) => {
  res.json({ ok: true, product: "Meridian", db: "sqlite" });
});

app.get("/api/sources", (_req, res) => {
  res.json({
    sources: db.prepare(`SELECT * FROM sources`).all(),
    notice:
      "Production PartySlate ingestion requires authorized API/data access or explicit permission.",
  });
});

app.get("/api/dashboard", async (_req, res) => {
  const active = `status = 'ACTIVE'`;
  const total = (
    db
      .prepare(`SELECT COUNT(*) c FROM organizations WHERE ${active}`)
      .get() as { c: number }
  ).c;
  const planners = (
    db
      .prepare(
        `SELECT COUNT(*) c FROM organizations WHERE ${active} AND type='EVENT_PLANNER'`,
      )
      .get() as { c: number }
  ).c;
  const venues = (
    db
      .prepare(
        `SELECT COUNT(*) c FROM organizations WHERE ${active} AND type='VENUE'`,
      )
      .get() as { c: number }
  ).c;
  const weekAgo = new Date(Date.now() - 7 * 864e5).toISOString();
  const newWeek = (
    db
      .prepare(
        `SELECT COUNT(*) c FROM organizations WHERE ${active} AND first_seen_at >= ?`,
      )
      .get(weekAgo) as {
      c: number;
    }
  ).c;
  const updated = (
    db
      .prepare(
        `SELECT COUNT(*) c FROM organizations WHERE ${active} AND last_changed_at >= ?`,
      )
      .get(weekAgo) as {
      c: number;
    }
  ).c;
  const dupes = (
    db
      .prepare(
        `SELECT COUNT(*) c FROM dedup_candidates WHERE status IN ('open','later')`,
      )
      .get() as { c: number }
  ).c;
  const avgQ = (
    db
      .prepare(`SELECT AVG(quality_score) a FROM organizations WHERE ${active}`)
      .get() as { a: number }
  ).a;
  const missingWebsite = (
    db
      .prepare(
        `SELECT COUNT(*) c FROM organizations WHERE ${active} AND (website IS NULL OR website='')`,
      )
      .get() as {
      c: number;
    }
  ).c;
  const missingEmail = (
    db
      .prepare(
        `SELECT COUNT(*) c FROM organizations WHERE ${active} AND (email IS NULL OR email='')`,
      )
      .get() as {
      c: number;
    }
  ).c;
  const geo = db
    .prepare(
      `SELECT city, COUNT(*) c FROM organizations WHERE ${active} AND city IS NOT NULL GROUP BY city ORDER BY c DESC LIMIT 8`,
    )
    .all();
  const recent = db
    .prepare(
      `SELECT o.business_name, h.change_type, h.created_at, o.id, o.type
       FROM change_history h JOIN organizations o ON o.id = h.organization_id
       ORDER BY h.created_at DESC LIMIT 12`,
    )
    .all();
  const lastRun = db
    .prepare(`SELECT * FROM crawl_runs ORDER BY started_at DESC LIMIT 1`)
    .get();
  const schedule = db.prepare(`SELECT * FROM job_schedule`).all();
  const insights = await getAI().qualityInsight({
    missingWebsite,
    missingEmail,
    dupes,
    newWeek,
  });
  log("info", "quality snapshot", {
    event: "quality.snapshot",
    avgScore: Math.round(avgQ || 0),
    missingWebsite,
    missingEmail,
  });
  res.json({
    total,
    planners,
    venues,
    newWeek,
    updated,
    dupes,
    avgQuality: Math.round(avgQ || 0),
    missingWebsite,
    missingEmail,
    geo,
    recent,
    lastRun,
    schedule,
    insights,
    aiProvider: process.env.OPENAI_API_KEY ? "openai" : "mock_llm",
  });
});

app.get("/api/organizations", (req, res) => {
  const {
    type,
    q,
    city,
    category,
    hasEmail,
    hasWebsite,
    sort = "updated_at",
    page = "1",
    limit = "20",
  } = req.query as Record<string, string>;
  const where: string[] = [`status = 'ACTIVE'`];
  const params: unknown[] = [];
  if (type) {
    where.push(`type = ?`);
    params.push(type);
  }
  if (city) {
    where.push(`lower(city) = lower(?)`);
    params.push(city);
  }
  if (hasEmail === "true") where.push(`email IS NOT NULL AND email != ''`);
  if (hasWebsite === "true")
    where.push(`website IS NOT NULL AND website != ''`);
  if (category) {
    where.push(`lower(services) LIKE ?`);
    params.push(`%${category.toLowerCase()}%`);
  }
  if (q) {
    where.push(
      `(business_name LIKE ? OR city LIKE ? OR email LIKE ? OR normalized_domain LIKE ? OR services LIKE ?)`,
    );
    const like = `%${q}%`;
    params.push(like, like, like, like, like);
  }
  const allowedSort = new Set([
    "updated_at",
    "business_name",
    "quality_score",
    "city",
    "last_seen_at",
  ]);
  const sortCol = allowedSort.has(sort) ? sort : "updated_at";
  const lim = Math.min(50, Math.max(1, Number(limit) || 20));
  const off = (Math.max(1, Number(page) || 1) - 1) * lim;
  const whereSql = where.join(" AND ");
  const total = (
    db
      .prepare(`SELECT COUNT(*) c FROM organizations WHERE ${whereSql}`)
      .get(...params) as { c: number }
  ).c;
  const rows = db
    .prepare(
      `SELECT * FROM organizations WHERE ${whereSql} ORDER BY ${sortCol} DESC LIMIT ? OFFSET ?`,
    )
    .all(...params, lim, off) as Record<string, unknown>[];
  res.json({
    total,
    page: Number(page) || 1,
    limit: lim,
    results: rows.map(orgView),
  });
});

app.get("/api/organizations/:id", async (req, res) => {
  const row = db
    .prepare(`SELECT * FROM organizations WHERE id = ?`)
    .get(req.params.id) as Record<string, unknown> | undefined;
  if (!row) return res.status(404).json({ error: "Not found" });
  const history = db
    .prepare(
      `SELECT * FROM change_history WHERE organization_id = ? ORDER BY created_at DESC LIMIT 40`,
    )
    .all(req.params.id);
  const dups = db
    .prepare(
      `SELECT * FROM dedup_candidates WHERE (org_a_id = ? OR org_b_id = ?) AND status IN ('open','later')`,
    )
    .all(req.params.id, req.params.id);
  const sources = db
    .prepare(
      `SELECT * FROM source_records WHERE organization_id = ? ORDER BY fetched_at DESC LIMIT 8`,
    )
    .all(req.params.id);
  const summary = await getAI().summarize(
    orgView(row) as unknown as Record<string, unknown>,
  );
  res.json({
    organization: orgView(row),
    history,
    duplicates: dups,
    source_records: sources,
    summary,
  });
});

app.get("/api/duplicates", (req, res) => {
  const status = (req.query.status as string) || "open";
  const rows = db
    .prepare(
      `SELECT d.*, a.business_name as a_name, a.city as a_city, a.type as a_type, a.website as a_website,
              a.phone as a_phone, a.email as a_email, a.quality_score as a_quality,
              b.business_name as b_name, b.city as b_city, b.type as b_type, b.website as b_website,
              b.phone as b_phone, b.email as b_email, b.quality_score as b_quality
       FROM dedup_candidates d
       JOIN organizations a ON a.id = d.org_a_id
       JOIN organizations b ON b.id = d.org_b_id
       WHERE d.status = ?
       ORDER BY d.confidence DESC`,
    )
    .all(status)
    .map((r) => ({
      ...(r as Record<string, unknown>),
      reasons: JSON.parse(
        String((r as Record<string, unknown>).reasons_json || "[]"),
      ),
    }));
  res.json({ results: rows });
});

app.post("/api/duplicates/:id/explain", async (req, res) => {
  const row = db
    .prepare(`SELECT * FROM dedup_candidates WHERE id = ?`)
    .get(req.params.id) as
    | { reasons_json: string; confidence: number }
    | undefined;
  if (!row) return res.status(404).json({ error: "Not found" });
  const text = await getAI().explainDuplicate(
    JSON.parse(row.reasons_json),
    row.confidence,
  );
  res.json({ explanation: text });
});

app.post("/api/duplicates/:id/resolve", (req, res) => {
  const { action } = req.body as { action: "merge" | "separate" | "later" };
  const pair = db
    .prepare(`SELECT * FROM dedup_candidates WHERE id = ?`)
    .get(req.params.id) as { org_a_id: string; org_b_id: string } | undefined;
  if (!pair) return res.status(404).json({ error: "Not found" });
  if (action === "later") {
    db.prepare(`UPDATE dedup_candidates SET status='later' WHERE id=?`).run(
      req.params.id,
    );
    return res.json({ ok: true });
  }
  if (action === "separate") {
    db.prepare(
      `UPDATE dedup_candidates SET status='separate', resolved_at=? WHERE id=?`,
    ).run(nowIso(), req.params.id);
    return res.json({ ok: true });
  }
  const a = db
    .prepare(`SELECT * FROM organizations WHERE id=?`)
    .get(pair.org_a_id) as Record<string, unknown>;
  const b = db
    .prepare(`SELECT * FROM organizations WHERE id=?`)
    .get(pair.org_b_id) as Record<string, unknown>;
  const survivor =
    (a.quality_score as number) >= (b.quality_score as number) ? a : b;
  const loser = survivor.id === a.id ? b : a;
  const fill = [
    "website",
    "phone",
    "email",
    "city",
    "state",
    "description",
    "venue_type",
    "capacity",
  ] as const;
  for (const f of fill) {
    if (!survivor[f] && loser[f]) survivor[f] = loser[f];
  }
  const q = qualityOf(survivor as never);
  const ts = nowIso();
  db.prepare(
    `UPDATE organizations SET website=?, phone=?, email=?, city=?, state=?, description=?, venue_type=?,
     capacity=?, quality_score=?, updated_at=? WHERE id=?`,
  ).run(
    survivor.website,
    survivor.phone,
    survivor.email,
    survivor.city,
    survivor.state,
    survivor.description,
    survivor.venue_type,
    survivor.capacity,
    q.score,
    ts,
    survivor.id,
  );
  db.prepare(
    `UPDATE organizations SET status='MERGED', merged_into_id=?, updated_at=? WHERE id=?`,
  ).run(survivor.id, ts, loser.id);
  db.prepare(
    `INSERT INTO change_history (id, organization_id, change_type, field, old_value, new_value, created_at)
     VALUES (?, ?, 'MERGED', 'merged_into', ?, ?, ?)`,
  ).run(id("chg"), loser.id, loser.id, survivor.id, ts);
  db.prepare(
    `UPDATE dedup_candidates SET status='merged', resolved_at=? WHERE id=?`,
  ).run(ts, req.params.id);
  res.json({ ok: true, survivorId: survivor.id });
});

app.post("/api/search/ai", async (req, res) => {
  const query = String(req.body.query || "");
  const parsed = parseSearchDeterministic(query);
  try {
    const extra = await getAI().parseSearch(query);
    Object.assign(parsed, extra);
  } catch (err) {
    log("warn", "ai parse fallback", {
      event: "ai.failure",
      error: String(err),
    });
  }
  res.json({ parsed, query });
});

app.post("/api/agent", async (req, res) => {
  const message = String(req.body.message || "").trim();
  if (!message) return res.status(400).json({ error: "Message is required" });

  const parsed = await getAI().parseSearch(message);
  const lower = message.toLowerCase();
  const active = "status = 'ACTIVE'";
  const resultRows = db
    .prepare(
      `SELECT id, business_name, type, city, state, website, email, quality_score
       FROM organizations WHERE ${active}
       ${parsed.type ? "AND type = ?" : ""}
       ${parsed.city ? "AND lower(city) = lower(?)" : ""}
       ${parsed.category ? "AND lower(services) LIKE ?" : ""}
       ${parsed.hasEmail ? "AND email IS NOT NULL AND email != ''" : ""}
       ${parsed.hasWebsite ? "AND website IS NOT NULL AND website != ''" : ""}
       ORDER BY quality_score DESC, updated_at DESC LIMIT 6`,
    )
    .all(
      ...(parsed.type ? [parsed.type] : []),
      ...(parsed.city ? [parsed.city] : []),
      ...(parsed.category
        ? [`%${String(parsed.category).toLowerCase()}%`]
        : []),
    ) as Array<Record<string, unknown>>;

  const total = (
    db
      .prepare(`SELECT COUNT(*) c FROM organizations WHERE ${active}`)
      .get() as {
      c: number;
    }
  ).c;
  const duplicateCount = (
    db
      .prepare(
        `SELECT COUNT(*) c FROM dedup_candidates WHERE status IN ('open','later')`,
      )
      .get() as { c: number }
  ).c;
  const missingEmail = (
    db
      .prepare(
        `SELECT COUNT(*) c FROM organizations WHERE ${active} AND (email IS NULL OR email='')`,
      )
      .get() as { c: number }
  ).c;
  const missingWebsite = (
    db
      .prepare(
        `SELECT COUNT(*) c FROM organizations WHERE ${active} AND (website IS NULL OR website='')`,
      )
      .get() as { c: number }
  ).c;

  let answer = `I found ${resultRows.length} matching organizations from the live Meridian dataset.`;
  if (lower.includes("duplicate")) {
    answer = `${duplicateCount} duplicate candidates are waiting for review. Start with the highest-confidence pairs before syncing CRM.`;
  } else if (lower.includes("missing") || lower.includes("quality")) {
    answer = `${missingWebsite} records are missing websites and ${missingEmail} are missing public business emails. Resolve those gaps before outreach.`;
  } else if (lower.includes("health") || lower.includes("overview")) {
    answer = `The active dataset contains ${total} organizations, with ${duplicateCount} duplicate candidates in the review queue.`;
  } else if (!resultRows.length) {
    answer =
      "I could not find a matching segment. Try naming a city, planner or venue, and whether you need an email or website.";
  }

  res.json({
    answer,
    parsed,
    provider: process.env.OPENAI_API_KEY
      ? "openai + deterministic tools"
      : "mock agent + deterministic tools",
    results: resultRows,
    suggestions: [
      "Show duplicate candidates that need review",
      "Which records are missing websites or emails?",
      "Find wedding venues in Miami with websites",
    ],
  });
});

app.post("/api/import/mock", async (_req, res) => {
  try {
    const stats = await withRetries(
      () => ingestFromAdapter(db, new MockPartySlateAdapter(), "manual"),
      "import.mock",
    );
    res.json(stats);
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

app.post("/api/import/authorized", async (_req, res) => {
  try {
    await new PartySlateAuthorizedAdapter().discover();
    res.json({ ok: true });
  } catch (err) {
    res.status(403).json({
      error: String(err),
      notice:
        "Production PartySlate ingestion requires authorized API/data access or explicit permission.",
    });
  }
});

app.post("/api/import/csv", async (req, res) => {
  const text = String(req.body.csv || "");
  let parsedRows: string[][];
  try {
    parsedRows = parseCsv(text);
  } catch (err) {
    return res.status(400).json({ error: String(err) });
  }
  if (parsedRows.length < 2)
    return res.status(400).json({ error: "CSV needs a header and rows" });
  const header = parsedRows[0].map((h) => h.trim().toLowerCase());
  const idx = (name: string) => header.indexOf(name);
  const records: RawRecord[] = [];
  for (let i = 1; i < parsedRows.length; i++) {
    const cols = parsedRows[i];
    const name =
      cols[idx("business_name")] || cols[idx("business name")] || cols[0];
    records.push({
      externalId: `csv_${i}_${name}`,
      businessName: name,
      contactName:
        cols[idx("contact_name")] || cols[idx("contact name")] || null,
      website: cols[idx("website")] || null,
      phone: cols[idx("phone")] || null,
      email: cols[idx("email")] || null,
      city: cols[idx("location")] || cols[idx("city")] || null,
      typeHint: /venue/i.test(cols[idx("type")] || "")
        ? "VENUE"
        : "EVENT_PLANNER",
      services: (cols[idx("services")] || "").split("|").filter(Boolean),
      sourceUrl: cols[idx("source_url")] || cols[idx("source url")] || null,
    });
  }
  const adapter = new CSVAdapter();
  adapter.load(records);
  const stats = await ingestFromAdapter(db, adapter, "csv");
  res.json(stats);
});

app.get("/api/export", (req, res) => {
  const type = req.query.type as string | undefined;
  const where = type ? `status='ACTIVE' AND type=?` : `status='ACTIVE'`;
  const rows = (
    type
      ? db.prepare(`SELECT * FROM organizations WHERE ${where}`).all(type)
      : db.prepare(`SELECT * FROM organizations WHERE ${where}`).all()
  ) as Record<string, unknown>[];
  const header = [
    "Business Name",
    "Contact Name",
    "Website",
    "Location",
    "Phone",
    "Email",
    "Type",
    "Source",
    "Source URL",
    "Last Updated",
  ];
  const lines = [header.join(",")];
  for (const r of rows) {
    const v = orgView(r) as Record<string, unknown>;
    lines.push(
      [
        v.business_name,
        v.contact_name,
        v.website,
        [v.city, v.state].filter(Boolean).join(", "),
        v.phone,
        v.email,
        v.type,
        v.source,
        v.source_url,
        v.updated_at,
      ]
        .map(csvEscape)
        .join(","),
    );
  }
  res.setHeader("Content-Type", "text/csv");
  res.setHeader(
    "Content-Disposition",
    `attachment; filename="meridian-${type || "all"}.csv"`,
  );
  res.send(lines.join("\n"));
});

app.post("/api/crm/sync", async (req, res) => {
  const ids: string[] = req.body.ids || [];
  const all = (
    ids.length
      ? ids.map((i) =>
          db
            .prepare(
              `SELECT * FROM organizations WHERE id=? AND status='ACTIVE'`,
            )
            .get(i),
        )
      : db.prepare(`SELECT * FROM organizations WHERE status='ACTIVE'`).all()
  ).filter(Boolean) as Record<string, unknown>[];
  let ok = 0;
  let errors = 0;
  for (const o of all) {
    try {
      const result = await mockCrm.syncOrganization({
        localId: o.id as string,
        name: o.business_name as string,
        type: o.type as string,
        website: o.website as string,
        email: o.email as string,
        phone: o.phone as string,
        city: o.city as string,
      });
      db.prepare(
        `INSERT INTO crm_sync_records (id, organization_id, crm_id, crm_provider, sync_status, last_sync_at, error)
         VALUES (?, ?, ?, 'mock', ?, ?, NULL)`,
      ).run(id("crm"), o.id, result.crmId, result.status, nowIso());
      ok++;
    } catch (err) {
      errors++;
      log("error", "crm sync failed", {
        event: "crm.failure",
        orgId: o.id,
        error: String(err),
      });
      db.prepare(
        `INSERT INTO crm_sync_records (id, organization_id, crm_provider, sync_status, last_sync_at, error)
         VALUES (?, ?, 'mock', 'error', ?, ?)`,
      ).run(id("crm"), o.id, nowIso(), String(err));
    }
  }
  res.json({ ok, errors, provider: "mock" });
});

app.get("/api/crm", (_req, res) => {
  const records = db
    .prepare(
      `SELECT s.*, o.business_name, o.type, o.city FROM crm_sync_records s
       JOIN organizations o ON o.id = s.organization_id
       ORDER BY s.last_sync_at DESC LIMIT 50`,
    )
    .all();
  res.json({ records, snapshot: mockCrm.snapshot() });
});

app.get("/api/jobs", (_req, res) => {
  res.json({
    schedule: db.prepare(`SELECT * FROM job_schedule`).all(),
    runs: db
      .prepare(`SELECT * FROM crawl_runs ORDER BY started_at DESC LIMIT 20`)
      .all(),
  });
});

app.post("/api/jobs/run", async (req, res) => {
  const kind = String(req.body.kind || "daily");
  try {
    const adapter = new MockPartySlateAdapter();
    const stats = await withRetries(
      () => ingestFromAdapter(db, adapter, kind),
      `job.${kind}`,
    );
    db.prepare(
      `UPDATE job_schedule SET last_run_id=?, next_run_at=? WHERE id=?`,
    ).run(stats.runId, nextRunAt(kind), kind);
    res.json(stats);
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

app.get("/api/roadmap", (_req, res) => {
  res.json({
    phases: [
      {
        id: "today",
        title: "Today",
        subtitle: "Discovery + data sources",
        status: "done",
      },
      {
        id: "mvp",
        title: "MVP",
        subtitle: "Collection + normalization",
        status: "done",
      },
      {
        id: "smart",
        title: "Smart data",
        subtitle: "AI classification + deduplication",
        status: "done",
      },
      {
        id: "auto",
        title: "Automation",
        subtitle: "Scheduled updates + change detection",
        status: "active",
      },
      {
        id: "crm",
        title: "CRM",
        subtitle: "Synchronization",
        status: "active",
      },
      {
        id: "intel",
        title: "Intelligence",
        subtitle: "AI search + recommendations",
        status: "next",
      },
      {
        id: "scale",
        title: "Scale",
        subtitle: "Multiple sources + production infrastructure",
        status: "later",
      },
    ],
  });
});

ensureSources();
await seedIfEmpty();

setInterval(() => {
  const due = db
    .prepare(`SELECT * FROM job_schedule WHERE enabled=1 AND next_run_at <= ?`)
    .get(nowIso()) as { id: string } | undefined;
  if (!due) return;
  log("info", "scheduled job due", { event: "import.start", source: due.id });
  void withRetries(
    () => ingestFromAdapter(db, new MockPartySlateAdapter(), due.id),
    `sched.${due.id}`,
  )
    .then((stats) => {
      db.prepare(
        `UPDATE job_schedule SET last_run_id=?, next_run_at=? WHERE id=?`,
      ).run(stats.runId, nextRunAt(due.id), due.id);
    })
    .catch((err) =>
      log("error", "scheduled job failed", { error: String(err) }),
    );
}, 60_000);

app.listen(PORT, () => {
  log("info", `Meridian API on :${PORT}`, {
    event: "records.processed",
    count: 0,
  });
});

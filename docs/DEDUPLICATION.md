# Deduplication (entity resolution)

## Goal

Identify the same real-world business across messy listings **without** merging distinct companies that share a generic name.

## Signals (deterministic, ordered)

| # | Signal | Weight | Notes |
|---|---|---|---|
| 1 | Exact normalized domain | 0.45 | Strongest. `www.` and protocol stripped. |
| 2 | Exact normalized phone | 0.30 | E.164-ish digits, US `1` prefix stripped |
| 3 | Exact email | 0.30 | Lowercased |
| 4 | Exact normalized business name | 0.20 | Legal suffixes removed |
| 5 | Name + city | 0.18 | Same normalized name + same city |
| 6 | Name + address-like location | 0.22 | City + state (+ venue type if present) |
| 7 | Fuzzy name similarity | 0.15 × similarity | Dice coefficient on character bigrams |

Scores are combined with a **saturating sum** (cap 1.0), not naive addition of all weights (which would exceed 1). Implementation: `min(1, sum(triggered weights))` with fuzzy contributing `0.15 * similarity` only if similarity ≥ 0.72.

Same `id` is skipped. Cross-type pairs (planner vs venue) require **domain or phone** to enter the queue (shared brand campuses exist, but name-only matches are suppressed).

## Confidence bands

| Score | Action |
|---|---|
| ≥ 0.95 | High-confidence duplicate — suggest merge, still confirm in UI |
| 0.80–0.95 | Review queue |
| < 0.80 | Treat as separate (not queued) |

Auto-merge is **off** in MVP. Ops always confirm.

## Algorithm

1. Normalize all records.
2. Block on cheap keys: domain, phone, email, first 8 chars of normalized name + city.
3. Score pairs inside blocks (avoids O(n²) full Cartesian product).
4. Keep best pair per unordered `{min(id), max(id)}`.
5. Persist `dedup_candidates` with `reasons[]` and `confidence`.
6. Human: Merge / Keep separate / Review later.

On **merge**: surviving record is the higher quality score (tie: older `first_seen_at`). Missing fields fill from the loser. Loser `status = MERGED`, `merged_into_id` set. History event `MERGED`.

## False positives

- Hotel chains sharing a phone tree
- “Events by Sarah” in two cities (blocked unless domain/phone/email)
- Venue and in-house planner under one domain (allowed into queue by domain rule — reviewer decides)

## False negatives

- Rebrands without shared identifiers
- Different DBAs, no shared phone/web
- Typos too far for bigram Dice

Mitigation: AI `resolveEntity()` can attach a **narrative**, but cannot raise score above 0.95 without a hard identifier in MVP.

## Manual review UX

Side-by-side A vs B, matching reasons, confidence %, merge / keep / later.

## Scalability

Blocking + SQLite/Postgres indexes on `normalized_domain`, `normalized_phone`, `normalized_business_name`, `city`. Next step: MinHash / LSH or a dedicated ER service when n > ~100k.

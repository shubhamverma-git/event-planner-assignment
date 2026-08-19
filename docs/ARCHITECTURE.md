# Architecture

## Context

Greenfield on a Vite + React 19 template. Meridian adds a small TypeScript API, a normalized store, and a premium operator UI.

**Local MVP database:** SQLite (`data/meridian.db`) so `npm run dev` works with no Docker.  
**Production target:** PostgreSQL (`docker-compose.yml`). Schema avoids Postgres-only types (no enums; `TEXT` + checks).

## Pipeline

```
                    ┌─────────────────┐
                    │   Data Sources  │
                    │ mock / CSV /    │
                    │ authorized API  │
                    └────────┬────────┘
                             ↓
                    ┌─────────────────┐
                    │ Source Adapters │
                    │ discover/fetch  │
                    │ parse/normalize │
                    └────────┬────────┘
                             ↓
                    ┌─────────────────┐
                    │ Acquisition     │
                    │ crawl_runs      │
                    └────────┬────────┘
                             ↓
                    ┌─────────────────┐
                    │ Parse / Extract │
                    └────────┬────────┘
                             ↓
                    ┌─────────────────┐
                    │ Normalize       │
                    │ quality score   │
                    └────────┬────────┘
                             ↓
                    ┌─────────────────┐
                    │ AI Classify     │
                    │ rules first     │
                    └────────┬────────┘
                             ↓
                    ┌─────────────────┐
                    │ Deduplicate     │
                    │ block + score   │
                    └────────┬────────┘
                             ↓
                    ┌─────────────────┐
                    │ SQLite/Postgres │
                    └──────┬──┬───────┘
                           ↓  ↓
                       Dashboard
                           ↓
                    CSV / CRM / AI
```

## Source adapters

```
SourceAdapter
    ├── MockPartySlateAdapter
    ├── PartySlateAuthorizedAdapter  (refuses without contract)
    ├── CSVAdapter
    └── FutureSourceAdapter
```

The HTTP layer never imports PartySlate HTML parsers. It calls `registry.get(id).ingest()`.

## AI

```
AIProvider
    ├── DeterministicProvider  (always on)
    ├── MockLLMProvider        (explanations, summaries)
    └── OpenAIProvider         (if OPENAI_API_KEY)
```

Used for: ambiguous type, NL search parse assist, duplicate *explanation*, quality narrative, org summary.  
Not used for: URL/phone/email parsing, SQL, exact match.

## CRM

```
CRMAdapter → MockCRMAdapter
```

Methods: `findOrganization`, `createOrganization`, `updateOrganization`, `syncOrganization`, `syncBatch`.

## Change detection

`content_hash` over canonical JSON of business fields. Compare on ingest:

- missing local id/domain/phone/name → **NEW**
- hash differs → **UPDATED** (`last_changed_at`)
- hash same → **UNCHANGED** (`last_seen_at` only)
- previously seen, absent from source run → **REMOVED** (monthly recon)

## Indexes

`normalized_domain`, `normalized_phone`, `normalized_business_name`, `type`, `city`, `status`, `quality_score`.

## Runtime

```
vite (5173)  ──proxy /api──►  express (8787)
                                  │
                                  sqlite data/meridian.db
```

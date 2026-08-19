# Meridian — Event Intelligence

Operator console for a **normalized, de-duplicated, CRM-ready** dataset of event planners and venues.

This is not a PartySlate scraper. Live PartySlate collection is **disabled**.

> Production PartySlate ingestion requires authorized API/data access or explicit permission.

The UI is an original B2B design. Figma was used as a **flow reference** only (the file was not accessible at build time).

## Run locally

```bash
npm install
npm run dev
```

- App: http://localhost:5173  
- API: http://localhost:8787  

SQLite file: `data/meridian.db` (created on first boot, seeded with a synthetic catalog).

Optional: copy `.env.example` to `.env` and set `OPENAI_API_KEY` for live summaries. Without a key, a mock + deterministic provider is used.

## What is implemented

- Pluggable source adapters (`MockPartySlate`, authorized stub, CSV)
- Normalization, quality scores, change history
- Blocking entity resolution + review UI
- Dashboard, planners, venues, detail, imports, export, mock CRM, jobs, roadmap
- Structured JSON logs

## Docs

- [Project analysis](docs/PROJECT_ANALYSIS.md)
- [Data sources](docs/DATA_SOURCE_ANALYSIS.md)
- [Compliance](docs/COMPLIANCE.md)
- [Architecture](docs/ARCHITECTURE.md)
- [Deduplication](docs/DEDUPLICATION.md)
- [Observability](docs/OBSERVABILITY.md)
- [Roadmap](docs/ROADMAP.md)

## Production database

Local MVP uses SQLite. `docker-compose.yml` starts PostgreSQL for a later cutover; schema is written in a Postgres-compatible subset.

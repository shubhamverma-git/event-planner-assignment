# Product roadmap

## TODAY — Discovery + data sources

- **Goal:** Know what we will and will not collect  
- **Features:** Source registry, compliance docs, mock adapter  
- **Technology:** Adapter interface, SQLite/Postgres-shaped schema  
- **Risks:** Temptation to scrape anyway  
- **Success:** Zero unauthorized HTTP to PartySlate

## MVP — Collection + normalization

- **Goal:** Operator can browse a clean catalog  
- **Features:** Ingest, normalize, quality scores, CSV export  
- **Technology:** Express API, React app, pipeline  
- **Risks:** Messy real-world data  
- **Success:** Seed + CSV round-trip with stable IDs

## SMART DATA — AI classification + deduplication

- **Goal:** Ambiguous records don’t poison CRM  
- **Features:** Planner/venue rules + LLM fallback, duplicate queue  
- **Technology:** `AIProvider`, blocking ER  
- **Risks:** False merges  
- **Success:** Review band used; auto-merge off

## AUTOMATION — Scheduled updates + change detection

- **Goal:** Dataset stays fresh without blind overwrites  
- **Features:** Daily / weekly / monthly jobs, content hash, history  
- **Technology:** In-process scheduler (MVP), later queue  
- **Risks:** Silent job failure  
- **Success:** Runs visible with retries

## CRM — Synchronization

- **Goal:** Push qualified orgs to sales systems  
- **Features:** `CRMAdapter`, mock Hub-like CRM, per-record status  
- **Technology:** Mapping table `crm_sync_records`  
- **Risks:** Duplicate CRM records  
- **Success:** Idempotent sync by local ID

## INTELLIGENCE — AI search + recommendations

- **Goal:** Ask the dataset in English  
- **Features:** NL → filters, insights, summaries  
- **Technology:** Deterministic parser + optional OpenAI  
- **Risks:** Hallucinated filters  
- **Success:** Parser covers the demo queries without a key

## SCALE — Multiple sources + production infrastructure

- **Goal:** Licensed feeds, Postgres, workers  
- **Features:** `FutureSourceAdapter`, Docker Postgres, auth  
- **Technology:** Postgres, object store for raw payloads, OpenTelemetry  
- **Risks:** Schema drift  
- **Success:** Adapter added without changing UI code

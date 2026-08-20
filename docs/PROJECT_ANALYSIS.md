# Project Analysis — Meridian Event Intelligence

**Product:** Meridian  
**Positioning:** Event-industry data intelligence (not a scraper, not a generic CRM)  
**Inspection date:** 20 August 2026  
**Baseline repo:** Vite 8 + React 19 + TypeScript with an Express + SQLite operator console, modular source adapters, ingestion pipeline, AI provider abstraction, and product UI already in place.

## Problem statement

Sales, partnerships, and research teams in the events industry need a trustworthy directory of **event planners** and **venues**. Public listings exist (for example PartySlate), but they are not:

- owned as a first-party dataset
- normalized or de-duplicated
- scored for completeness
- exportable into CRM workflows
- auditable for provenance and change

Meridian’s job is to turn **authorized, permitted sources** into a **durable, queryable, CRM-ready intelligence layer**, with humans in the loop for ambiguous matches and with compliance as a product constraint—not an afterthought.

## User personas

| Persona                | Goal                                       | Jobs to be done                                                   |
| ---------------------- | ------------------------------------------ | ----------------------------------------------------------------- |
| **Partnerships / BD**  | Find planners and venues worth contacting  | Search, filter by city/type/completeness, export, CRM sync        |
| **Data operations**    | Keep the dataset clean                     | Run imports, review duplicates, inspect quality, watch crawl runs |
| **RevOps / CRM owner** | Keep HubSpot/Salesforce aligned            | Batch sync, see errors, avoid duplicate CRM records               |
| **Compliance / legal** | Prove we did not scrape prohibited sources | Source adapters, audit logs, documented restrictions              |

## User journey

1. Open the dashboard and immediately see **dataset health** (counts, quality, duplicates, automation).
2. Ask a natural-language question _or_ use structured filters (“wedding planners in New York with websites and emails”).
3. Scan planners vs venues, sort by quality or recency.
4. Open an organization: contact, provenance, quality, AI summary, change history, possible duplicates.
5. Resolve duplicate pairs (merge / keep separate / later).
6. Import from an authorized adapter or CSV; review created / updated / invalid.
7. Export CSV or sync a mock CRM.
8. Trigger or inspect scheduled refresh jobs and see what changed.

Figma (`TCE --- Owned`, node `1-47`) could not be loaded (unauthenticated / timeout). Flow is inferred from the assignment’s information architecture and improved rather than pixel-copied: command-style search, quality as a first-class column, side-by-side duplicate review, import stepper, in-product compliance on sources.

## Functional requirements (MVP)

- Separate **EVENT_PLANNER** and **VENUE** (plus **OTHER** when classification is uncertain)
- Pluggable **source adapters** (mock PartySlate, authorized stub, CSV)
- Normalize names, phones, emails, URLs, domains, locations, categories
- Entity resolution with confidence scores and manual review
- Validation + quality score; never invent missing fields
- Provenance: source, URL, first/last seen, last changed, content hash, change history
- Dashboard, global/AI search, list pages, detail, duplicates, imports, export, CRM, automation, roadmap
- Works **without** an LLM API key

## Non-functional requirements

- Compliance-first acquisition (no ToS/robots circumvention)
- Structured logging for imports, failures, quality, CRM
- Responsive (desktop / tablet / mobile) with adapted navigation
- Local MVP runs with a single `npm run dev` (SQLite)
- Schema is PostgreSQL-shaped for production

## Assumptions

- Users are internal operators, not public consumers of a marketplace
- Mock catalog is **synthetic**, PartySlate-shaped, not scraped
- Emails are treated as **public business emails** in the mock; production must not collect private/personal inboxes without a lawful basis
- Figma is a flow reference, not a visual spec
- Recruiter evaluation values architecture, compliance, and UX judgment over pixel matching

## Constraints

- PartySlate Terms of Use prohibit automated queries, scraping, and harvesting Pro information for commercial use (see `docs/COMPLIANCE.md`)
- No Figma file contents were available at build time
- Local stack uses Express, SQLite, and reusable React/CSS primitives rather than a third-party UI kit
- LLM features must degrade to deterministic + mock providers

## Risks

| Risk                             | Mitigation                                                      |
| -------------------------------- | --------------------------------------------------------------- |
| Unauthorized scraping            | Mock adapter only; authorized adapter is a documented stub      |
| False-positive merges            | Thresholds + mandatory review band 0.80–0.95                    |
| Spam / CAN-SPAM misuse of emails | Export is for CRM; product copy warns against unsolicited email |
| SQLite vs Postgres drift         | Shared SQL dialect subset; compose file for Postgres            |
| LLM hallucination                | Deterministic pipeline owns facts; LLM explains/classifies only |

## MVP scope

In:

- Full operator UI listed above
- MockPartySlate ingest + CSV import
- Normalization, quality, dedup, change detection
- Mock CRM + mock scheduler
- AI abstraction (OpenAI optional, mock + rules always)

Out:

- Live PartySlate HTTP scraping
- Real HubSpot/Salesforce credentials
- Multi-tenant auth
- Production crawler fleet

## Future scope

Authorized APIs, multi-source graph, true incremental crawls, production CRM, SSO, warehouse sync, recommendation models.

## Success metrics

- Time-to-first-useful-list < 30s after seed
- Duplicate review queue actionable (precision of auto-merge candidates)
- % records with website + location (quality)
- Import runs fully attributed (created/updated/invalid)
- Zero production calls to unauthorized sources (architectural test)

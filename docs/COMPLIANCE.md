# Compliance

This document is product engineering guidance, **not legal advice**.

## Policy in one sentence

Meridian only ingests data from **adapters that are explicitly permitted**. Live PartySlate scraping is **disabled by design**.

> Production PartySlate ingestion requires authorized API/data access or explicit permission.

## What we will not do

- Bypass CAPTCHA, authentication, or access controls
- Evade rate limits or rotate IPs to hide identity
- Circumvent `robots.txt` or technical protections
- Scrape areas ToS mark as off-limits
- Harvest private personal information
- Build workarounds around a denied source
- Use collected emails for unsolicited marketing without a lawful basis and consent/opt-out process

## Source governance

Every adapter implements `SourceAdapter` and declares:

- `compliance.authorized` (boolean)
- `compliance.basis` (contract / mock / operator_upload)
- `robotsPolicy` snapshot date when a web source is ever used

The pipeline refuses to register an unauthorized live PartySlate HTTP client.

## Privacy & anti-spam

| Topic | Stance |
|---|---|
| Business emails | Store only when the source presents them as public business contacts |
| Personal emails | Out of scope |
| Phone | Public business numbers only |
| CAN-SPAM / CASL / GDPR | Export is for **CRM of the operator’s own outreach program**; Meridian is not an email blaster |
| Retention | `first_seen_at` / `last_seen_at`; merged records retained for audit, not deleted silently |
| Right-ish erasure | Operator can mark `REMOVED`; history remains for audit |

## Provenance (audit)

Every organization row tracks `source`, `source_url`, `first_seen_at`, `last_seen_at`, `last_changed_at`, `content_hash`.  
`source_records` stores the raw payload.  
`change_history` stores NEW / UPDATED / UNCHANGED / REMOVED / MERGED.

## LLM compliance

- No LLM call may fetch PartySlate HTML
- Summaries are generated only from **already stored, authorized fields**
- Application runs fully without `OPENAI_API_KEY`

## Operator checklist before a new live source

1. Written permission or API agreement
2. Field allow-list (no extra PII)
3. Rate limit + identifiable user agent
4. Snapshot of ToS + robots.txt dated
5. Legal review of commercial use
6. Adapter `authorized: true` flipped only after (1)–(5)

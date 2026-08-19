# Data Source Analysis

**Inspected:** 19 August 2026  
**Reference source:** [partyslate.com](https://www.partyslate.com/)

## Summary

**Automated collection from PartySlate is not authorized for this product.**  
`robots.txt` is relatively permissive for `User-agent: *`, but **Terms of Use explicitly forbid automated queries, scraping, and harvesting professional information.** Contractual terms override a liberal robots file for a commercial intelligence product.

**Production PartySlate ingestion requires authorized API/data access or explicit written permission.**

The MVP uses `MockPartySlateAdapter` (synthetic records in the PartySlate *shape*: planners vs venues, cities, services). `PartySlateAuthorizedAdapter` is a compile-ready stub that throws until credentials and a contract exist.

## What was inspected

| Artifact | Result |
|---|---|
| `https://www.partyslate.com/robots.txt` | Fetched. `User-agent: *` → `Allow: /`. Sitemap present. Bingbot and AhrefsBot have extra `Disallow` rules for faceted search and photo query strings. |
| Consumer Terms of Use | `https://www.partyslate.com/terms-of-use` — Effective Date **1 December 2015**. Strong anti-automation language. |
| Newer legal ToS page | `https://www.partyslate.com/legal/terms-of-use` — also prohibits using automated tools to scrape or copy data without permission. |
| Professional Terms of Use | Referenced from consumer ToS (“located here”). Public URL `/legal/professional-terms-of-use` returned **404** at inspection time. Not used as a loophole. |
| Figma | `https://www.figma.com/design/ey6qhksyTy9VXDCJ201zij/TCE---Owned?node-id=1-47` — **not accessible** (auth/timeout). No screenshots in-repo. |
| Public API | No documented public listing API found for third-party commercial ingestion. |

## robots.txt (abridged)

```
Sitemap: https://www.partyslate.com/sitemap.xml
User-agent: *
Allow: /
```

Interpretation for Meridian:

- `Allow: /` is **not** a license to commercially scrape.
- Search-engine exceptions in ToS are for **general-purpose search engines and non-commercial public archives** displaying hyperlinks—not a B2B data product.
- Photo/query `Disallow` rules for Bingbot/AhrefsBot show they care about crawl load and thin URLs.

## Terms that block scraping (consumer ToS)

Quoted in substance (not a substitute for legal review):

- **No Automated Queries.** No screen/database scraping, spiders, robots, crawlers, or other automated activity, except a narrow search-engine exception.
- **Do not harvest PII / account names** or use site communications for commercial solicitation.
- **Do not harvest information about users or Pros for any purpose.**
- **Commercial use of Content** requires express written consent.
- **Do not circumvent** security or copy-limiting features.

The updated `/legal/terms-of-use` page independently lists: do not use automated tools to scrape or copy data from PartySlate without permission.

## Public / private boundary

| Allowed conceptually (with permission / API) | Not allowed |
|---|---|
| Business name as publicly listed | Authenticated-only account data |
| Public venue/planner marketing profile fields | Private emails, messages, inquiries |
| City / public services tags | Bypassing CAPTCHA, login, paywalls |
| Source URL of a public profile **if licensed** | Rate-limit evasion, IP rotation, robots circumvention |

## Technical restrictions (observed / assumed)

- No official partner API in this repository or public docs reviewed
- Likely bot detection on listing pages (not probed; probing would be a scrape attempt)
- Photo-collection query strings restricted for some bots

## Adapter decision

| Adapter | MVP status |
|---|---|
| `MockPartySlateAdapter` | **Implemented** — synthetic, labeled source `mock_partyslate` |
| `PartySlateAuthorizedAdapter` | **Stub** — requires `PARTYSLATE_API_KEY` + contract; refuses to run otherwise |
| `CSVAdapter` | **Implemented** — operator-owned files |
| Future adapters | Google Business Profile, licensed data vendors, partner exports |

## Rate limits

Not applicable to mock. Authorized adapter must honor partner SLA (default: 1 rps, exponential backoff) when implemented.

## Data fields we will ingest *when authorized*

Business name, contact name (public), website, location, phone, public business email, type, services, source URL. **Never invent** missing values. **Never** collect private contact data.

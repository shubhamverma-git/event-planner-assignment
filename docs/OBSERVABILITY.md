# Observability

## Structured logs

JSON lines to stdout from `server/lib/logger.ts`:

```
{ "ts", "level", "msg", "event", ...fields }
```

Events:

| Event | Fields |
|---|---|
| `import.start` / `import.complete` | `runId`, `source`, `durationMs`, `discovered`, `created`, `updated`, `duplicates`, `invalid`, `errors` |
| `source.failure` | `source`, `error` |
| `records.processed` | `count`, `runId` |
| `dedup.summary` | `pairs`, `high`, `review`, `pct` |
| `quality.snapshot` | `avgScore`, `missingWebsite`, `missingEmail` |
| `ai.failure` | `provider`, `error` |
| `crm.failure` | `orgId`, `error` |
| `job.retry` | `job`, `attempt`, `error` |

## Crawl runs table

`crawl_runs` stores status, timestamps, counters, and last error. UI **Automation** page is the operator-facing view.

## Failure handling

Jobs retry 3 times with exponential backoff (200ms, 800ms, 3200ms). Terminal failure: `status = failed`, error string stored, dashboard banner.

## What we do not log

Raw emails in debug dumps at `info` level; logger redacts `email` / `phone` values to hashes except in `debug`.

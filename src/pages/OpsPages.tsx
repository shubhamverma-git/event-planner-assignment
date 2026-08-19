import { useEffect, useState } from 'react'
import { api, type JobsPayload, type RunStats } from '../lib/api'
import { PageHeader, StatusBadge } from '../components/ui'

export function AutomationPage() {
  const [data, setData] = useState<JobsPayload | null>(null)
  const [last, setLast] = useState<RunStats | null>(null)

  function load() {
    api.jobs().then(setData)
  }
  useEffect(load, [])

  async function run(kind: string) {
    const stats = await api.runJob(kind)
    setLast(stats)
    load()
  }

  return (
    <>
      <PageHeader kicker="Freshness" title="Scheduled updates" />
      <p className="lede">
        Daily incremental, weekly refresh, monthly reconciliation. MVP runs in-process with retries. Production should move this to a worker queue.
      </p>
      <div className="grid-3">
        {data?.schedule.map((s) => (
          <div key={s.id} className="panel">
            <h2>{s.name}</h2>
            <p className="meta">{s.cadence}</p>
            <p>Next: {s.next_run_at?.slice(0, 16).replace('T', ' ')}</p>
            <button className="btn primary" type="button" onClick={() => run(s.id)}>
              Run now
            </button>
          </div>
        ))}
      </div>
      {last && <p className="toast">Last run created {last.created}, updated {last.updated}, unchanged {last.unchanged}.</p>}
      <section className="panel">
        <h2>Crawl runs</h2>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Job</th>
                <th>Status</th>
                <th>Discovered</th>
                <th>Created</th>
                <th>Updated</th>
                <th>Dupes</th>
                <th>Errors</th>
                <th>Started</th>
              </tr>
            </thead>
            <tbody>
              {(data?.runs || []).map((r) => (
                <tr key={String(r.id)}>
                  <td>{String(r.job_kind)}</td>
                  <td><StatusBadge tone={r.status === 'completed' ? 'good' : r.status === 'failed' ? 'bad' : 'warn'}>{String(r.status)}</StatusBadge></td>
                  <td>{String(r.records_discovered)}</td>
                  <td>{String(r.records_created)}</td>
                  <td>{String(r.records_updated)}</td>
                  <td>{String(r.duplicates_found)}</td>
                  <td>{String(r.error_count)}</td>
                  <td>{String(r.started_at).slice(0, 19).replace('T', ' ')}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </>
  )
}

export function CrmPage() {
  const [data, setData] = useState<Awaited<ReturnType<typeof api.crm>> | null>(null)
  const [msg, setMsg] = useState<string | null>(null)

  function load() {
    api.crm().then(setData)
  }
  useEffect(load, [])

  async function syncAll() {
    const r = await api.crmSync()
    setMsg(`Synced ${r.ok} organizations (${r.errors} errors) to mock CRM.`)
    load()
  }

  return (
    <>
      <PageHeader
        kicker="Go-to-market"
        title="CRM sync"
        actions={
          <button className="btn primary" type="button" onClick={syncAll}>
            Sync all active
          </button>
        }
      />
      <p className="lede">
        `CRMAdapter` is implemented with a mock. HubSpot or Salesforce can replace `MockCRMAdapter` without touching the UI.
      </p>
      {msg && <p className="toast">{msg}</p>}
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Organization</th>
              <th>Type</th>
              <th>CRM ID</th>
              <th>Status</th>
              <th>Last sync</th>
              <th>Error</th>
            </tr>
          </thead>
          <tbody>
            {(data?.records || []).map((r) => (
              <tr key={String(r.id)}>
                <td>{String(r.business_name)}</td>
                <td>{String(r.type)}</td>
                <td>{String(r.crm_id || '—')}</td>
                <td>{String(r.sync_status)}</td>
                <td>{String(r.last_sync_at || '').slice(0, 19)}</td>
                <td>{String(r.error || '—')}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  )
}

export function SourcesPage() {
  const [data, setData] = useState<Awaited<ReturnType<typeof api.sources>> | null>(null)
  useEffect(() => {
    api.sources().then(setData)
  }, [])
  return (
    <>
      <PageHeader kicker="Compliance" title="Data sources" />
      <div className="banner">{data?.notice}</div>
      <div className="grid-2">
        {(data?.sources || []).map((s) => (
          <article key={String(s.id)} className="panel">
            <h2>{String(s.name)}</h2>
            <p className="meta">{String(s.kind)} · {s.authorized ? 'authorized' : 'not authorized'}</p>
            <p>{String(s.basis)}</p>
          </article>
        ))}
      </div>
    </>
  )
}

export function RoadmapPage() {
  const [phases, setPhases] = useState<Array<{ id: string; title: string; subtitle: string; status: string }>>([])
  useEffect(() => {
    api.roadmap().then((r) => setPhases(r.phases))
  }, [])
  return (
    <>
      <PageHeader kicker="Product" title="Where this goes" />
      <ol className="road">
        {phases.map((p, i) => (
          <li key={p.id} className={p.status}>
            <span>{String(i + 1).padStart(2, '0')}</span>
            <div>
              <strong>{p.title}</strong>
              <p>{p.subtitle}</p>
            </div>
            <em>{p.status}</em>
          </li>
        ))}
      </ol>
    </>
  )
}

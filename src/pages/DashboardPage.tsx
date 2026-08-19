import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { api, type Dashboard } from '../lib/api'
import { ErrorState, LoadingState, PageHeader, StatusBadge } from '../components/ui'
import { timeAgo, typeLabel } from '../lib/format'

export function DashboardPage() {
  const [data, setData] = useState<Dashboard | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const [q, setQ] = useState('')
  const [hint, setHint] = useState<string | null>(null)
  const nav = useNavigate()

  useEffect(() => {
    api.dashboard().then(setData).catch((e: Error) => setErr(e.message))
  }, [])

  async function onAsk(e: React.FormEvent) {
    e.preventDefault()
    const { parsed } = await api.searchAi(q)
    const qs = new URLSearchParams()
    if (parsed.type) qs.set('type', String(parsed.type))
    if (parsed.city) qs.set('city', String(parsed.city))
    if (parsed.category) qs.set('category', String(parsed.category))
    if (parsed.hasEmail) qs.set('hasEmail', 'true')
    if (parsed.hasWebsite) qs.set('hasWebsite', 'true')
    if (parsed.q && !parsed.city) qs.set('q', String(parsed.q))
    const path = parsed.type === 'VENUE' ? '/venues' : parsed.type === 'EVENT_PLANNER' ? '/planners' : '/planners'
    setHint(`Interpreted as ${[parsed.type, parsed.city, parsed.category, parsed.hasEmail && 'has email', parsed.hasWebsite && 'has website'].filter(Boolean).join(' · ') || 'keyword search'}`)
    nav(`${path}?${qs.toString()}`)
  }

  if (err) return <ErrorState message={err} />
  if (!data) return <LoadingState />

  const maxGeo = Math.max(...data.geo.map((g) => g.c), 1)

  return (
    <>
      <PageHeader kicker="Dataset health" title="Event intelligence">
        <form className="ask" onSubmit={onAsk}>
          <label htmlFor="ask">Search or ask</label>
          <div className="ask-row">
            <input
              id="ask"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Find luxury wedding venues in Miami with websites…"
            />
            <button type="submit" className="btn primary">Search</button>
          </div>
          {hint && <p className="hint">{hint}</p>}
        </form>
      </PageHeader>

      <section className="hero-stats">
        <Stat n={data.total} l="Organizations" to="/planners" />
        <Stat n={data.planners} l="Event planners" to="/planners" />
        <Stat n={data.venues} l="Venues" to="/venues" />
        <Stat n={`${data.avgQuality}%`} l="Avg. data quality" />
      </section>

      <section className="grid-2">
        <div className="panel">
          <h2>Opportunity this week</h2>
          <ul className="dl">
            <li><span>New organizations</span><b>{data.newWeek}</b></li>
            <li><span>Updated records</span><b>{data.updated}</b></li>
            <li><span>Duplicate candidates</span><Link to="/duplicates">{data.dupes} to review</Link></li>
            <li><span>Missing websites</span><b>{data.missingWebsite}</b></li>
            <li><span>Missing public emails</span><b>{data.missingEmail}</b></li>
          </ul>
        </div>
        <div className="panel">
          <h2>AI insights</h2>
          <p className="meta">Provider: {data.aiProvider}. Facts stay deterministic; this layer explains gaps.</p>
          <ul className="insights">
            {data.insights.map((t) => (
              <li key={t}>{t}</li>
            ))}
          </ul>
        </div>
      </section>

      <section className="grid-2">
        <div className="panel">
          <h2>Geographic concentration</h2>
          <ul className="bars">
            {data.geo.map((g) => (
              <li key={g.city}>
                <span>{g.city}</span>
                <div className="bar"><i style={{ width: `${(g.c / maxGeo) * 100}%` }} /></div>
                <b>{g.c}</b>
              </li>
            ))}
          </ul>
        </div>
        <div className="panel">
          <h2>Recent activity</h2>
          <ul className="feed">
            {data.recent.map((r) => (
              <li key={r.id + r.created_at + r.change_type}>
                <StatusBadge tone={r.change_type === 'NEW' ? 'good' : r.change_type === 'UPDATED' ? 'warn' : 'neutral'}>
                  {r.change_type}
                </StatusBadge>
                <Link to={`/organizations/${r.id}`}>{r.business_name}</Link>
                <span>{typeLabel(r.type)} · {timeAgo(r.created_at)}</span>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="panel">
        <h2>Automation</h2>
        <div className="pills">
          {data.schedule.map((s) => (
            <div key={s.id} className="pill">
              <strong>{s.name}</strong>
              <span>Next {timeAgo(s.next_run_at).replace('ago', '').trim() === 'just now' ? 'due' : s.next_run_at.slice(0, 16).replace('T', ' ')}</span>
            </div>
          ))}
          <Link className="btn" to="/automation">Open jobs</Link>
        </div>
      </section>
    </>
  )
}

function Stat({ n, l, to }: { n: number | string; l: string; to?: string }) {
  const inner = (
    <>
      <strong>{n}</strong>
      <span>{l}</span>
    </>
  )
  return to ? <Link className="stat" to={to}>{inner}</Link> : <div className="stat">{inner}</div>
}

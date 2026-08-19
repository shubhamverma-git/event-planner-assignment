import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { api, type OrgDetail } from '../lib/api'
import { ErrorState, LoadingState, PageHeader, QualityMeter, StatusBadge } from '../components/ui'
import { loc, timeAgo, typeLabel } from '../lib/format'

export function OrgDetailPage() {
  const { id } = useParams()
  const [data, setData] = useState<OrgDetail | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const [toast, setToast] = useState<string | null>(null)

  useEffect(() => {
    if (!id) return
    api.org(id).then(setData).catch((e: Error) => setErr(e.message))
  }, [id])

  if (err) return <ErrorState message={err} />
  if (!data) return <LoadingState />
  const o = data.organization
  const q = o.quality

  async function sync() {
    await api.crmSync([o.id])
    setToast('Queued to mock CRM')
    const fresh = await api.org(o.id)
    setData(fresh)
  }

  return (
    <>
      <PageHeader
        kicker={typeLabel(o.type)}
        title={o.business_name}
        actions={
          <>
            <a className="btn" href={o.source_url || '#'} target="_blank" rel="noreferrer">
              View source
            </a>
            <a className="btn" href={api.exportUrl(o.type)}>
              Export {typeLabel(o.type)}s
            </a>
            <button className="btn primary" type="button" onClick={sync}>
              Sync CRM
            </button>
          </>
        }
      >
        <p className="lede">{loc(o.city, o.state)}</p>
      </PageHeader>
      {toast && <p className="toast">{toast}</p>}

      <section className="grid-2">
        <div className="panel">
          <h2>Contact</h2>
          <ul className="dl">
            <li><span>Name</span><b>{o.contact_name || '—'}</b></li>
            <li><span>Website</span><b>{o.website ? <a href={o.website}>{o.website}</a> : '—'}</b></li>
            <li><span>Phone</span><b>{o.phone || '—'}</b></li>
            <li><span>Email</span><b>{o.email || '—'}</b></li>
            {o.venue_type && <li><span>Venue type</span><b>{o.venue_type}</b></li>}
            {o.capacity != null && <li><span>Capacity</span><b>{o.capacity}</b></li>}
          </ul>
        </div>
        <div className="panel">
          <h2>AI summary</h2>
          <p>{data.summary}</p>
          <p className="meta">Generated from stored public fields only.</p>
        </div>
      </section>

      <section className="grid-2">
        <div className="panel">
          <h2>Services</h2>
          <div className="tags">{(o.services || []).map((s) => <span key={s}>{s}</span>)}</div>
          <p className="body">{o.description}</p>
        </div>
        <div className="panel">
          <h2>Data quality · {o.quality_score}%</h2>
          <QualityMeter score={o.quality_score} />
          <ul className="checks">
            <li className={q.business ? 'on' : ''}>Business name</li>
            <li className={q.website ? 'on' : ''}>Website</li>
            <li className={q.phone ? 'on' : ''}>Phone</li>
            <li className={q.email ? 'on' : ''}>Email</li>
            <li className={q.location ? 'on' : ''}>Location</li>
            <li className={q.type ? 'on' : ''}>Type</li>
          </ul>
        </div>
      </section>

      <section className="grid-2">
        <div className="panel">
          <h2>Provenance</h2>
          <ul className="dl">
            <li><span>Source</span><b>{o.source}</b></li>
            <li><span>First seen</span><b>{timeAgo(o.first_seen_at)}</b></li>
            <li><span>Last seen</span><b>{timeAgo(o.last_seen_at)}</b></li>
            <li><span>Last changed</span><b>{timeAgo(o.last_changed_at)}</b></li>
            <li><span>CRM</span><b>{o.crm ? `${o.crm.sync_status} · ${o.crm.crm_id}` : 'Not synced'}</b></li>
          </ul>
        </div>
        <div className="panel">
          <h2>Possible duplicates</h2>
          {data.duplicates.length === 0 ? (
            <p className="meta">None in the review queue.</p>
          ) : (
            <ul>
              {data.duplicates.map((d) => (
                <li key={d.id}>
                  <Link to="/duplicates">{Math.round(d.confidence * 100)}% · {d.status}</Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>

      <section className="panel">
        <h2>Change history</h2>
        <ul className="feed">
          {data.history.map((h) => (
            <li key={h.id}>
              <StatusBadge>{h.change_type}</StatusBadge>
              <span>
                {h.field ? `${h.field}: ${h.old_value || '∅'} → ${h.new_value || '∅'}` : o.business_name}
              </span>
              <span>{timeAgo(h.created_at)}</span>
            </li>
          ))}
        </ul>
      </section>
    </>
  )
}

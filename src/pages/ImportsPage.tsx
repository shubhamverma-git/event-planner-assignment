import { useState } from 'react'
import { api, type RunStats } from '../lib/api'
import { PageHeader } from '../components/ui'

const SAMPLE = `business_name,contact_name,website,city,phone,email,type,services
Cedar & Clay Events,Mina Park,https://cedarclay.events,Portland,(503) 555-0444,mina@cedarclay.events,EVENT_PLANNER,Wedding|Social
The Sample Room,,https://sampleroom.venue,Chicago,(312) 555-0411,hold@sampleroom.venue,VENUE,Corporate`

export function ImportsPage() {
  const [csv, setCsv] = useState(SAMPLE)
  const [result, setResult] = useState<RunStats | null>(null)
  const [step, setStep] = useState(0)
  const [err, setErr] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function runCsv() {
    setBusy(true)
    setErr(null)
    try {
      setStep(1)
      const stats = await api.importCsv(csv)
      setResult(stats)
      setStep(2)
    } catch (e) {
      setErr(String(e))
    } finally {
      setBusy(false)
    }
  }

  async function runMock() {
    setBusy(true)
    setErr(null)
    try {
      const stats = await api.importMock()
      setResult(stats)
      setStep(2)
    } catch (e) {
      setErr(String(e))
    } finally {
      setBusy(false)
    }
  }

  async function runAuth() {
    setBusy(true)
    setErr(null)
    try {
      await api.importAuthorized()
    } catch (e) {
      setErr(String(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <PageHeader kicker="Acquisition" title="Imports" />
      <ol className="steps">
        <li className={step >= 0 ? 'on' : ''}>Choose source</li>
        <li className={step >= 1 ? 'on' : ''}>Validate & normalize</li>
        <li className={step >= 2 ? 'on' : ''}>Results</li>
      </ol>
      <section className="grid-2">
        <div className="panel">
          <h2>Mock PartySlate</h2>
          <p>Synthetic catalog. Re-running is idempotent besides last-seen timestamps.</p>
          <button className="btn primary" type="button" disabled={busy} onClick={runMock}>
            Run mock ingest
          </button>
        </div>
        <div className="panel">
          <h2>PartySlate authorized API</h2>
          <p>Blocked until a contract and key exist. No workaround.</p>
          <button className="btn" type="button" disabled={busy} onClick={runAuth}>
            Attempt authorized ingest
          </button>
        </div>
      </section>
      <section className="panel">
        <h2>CSV (operator-owned)</h2>
        <p className="meta">Header: business_name, contact_name, website, city, phone, email, type, services (pipe-separated)</p>
        <textarea value={csv} onChange={(e) => setCsv(e.target.value)} rows={8} />
        <button className="btn primary" type="button" disabled={busy} onClick={runCsv}>
          Preview → import
        </button>
      </section>
      {err && <p className="error-line">{err}</p>}
      {result && (
        <section className="panel">
          <h2>Run {result.runId}</h2>
          <ul className="dl">
            <li><span>Discovered</span><b>{result.discovered}</b></li>
            <li><span>Created</span><b>{result.created}</b></li>
            <li><span>Updated</span><b>{result.updated}</b></li>
            <li><span>Unchanged</span><b>{result.unchanged}</b></li>
            <li><span>Duplicates in queue</span><b>{result.duplicates}</b></li>
            <li><span>Invalid</span><b>{result.invalid}</b></li>
            <li><span>Errors</span><b>{result.errors}</b></li>
          </ul>
        </section>
      )}
    </>
  )
}

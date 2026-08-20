import { useEffect, useState } from "react";
import { api, type Duplicate } from "../lib/api";
import {
  EmptyState,
  ErrorState,
  PageHeader,
  QualityMeter,
} from "../components/ui";

export function DuplicatesPage() {
  const [rows, setRows] = useState<Duplicate[]>([]);
  const [err, setErr] = useState<string | null>(null);
  const [status, setStatus] = useState("open");
  const [explain, setExplain] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);

  function load(s = status) {
    api
      .duplicates(s)
      .then((r) => setRows(r.results))
      .catch((e: Error) => setErr(e.message));
  }

  useEffect(() => {
    api
      .duplicates(status)
      .then((r) => setRows(r.results))
      .catch((e: Error) => setErr(e.message));
  }, [status]);

  async function act(id: string, action: string) {
    setBusy(id);
    await api.resolveDup(id, action);
    setBusy(null);
    load();
  }

  async function why(id: string) {
    const { explanation } = await api.explainDup(id);
    setExplain((e) => ({ ...e, [id]: explanation }));
  }

  if (err) return <ErrorState message={err} />;

  return (
    <>
      <PageHeader kicker="Entity resolution" title="Duplicate review" />
      <div className="filters">
        <select value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="open">Open</option>
          <option value="later">Review later</option>
          <option value="merged">Merged</option>
          <option value="separate">Kept separate</option>
        </select>
      </div>
      {rows.length === 0 ? (
        <EmptyState
          title="Queue is clear"
          body="No pairs in this status. Run an import to regenerate candidates."
        />
      ) : (
        rows.map((d) => (
          <article key={d.id} className="compare">
            <header>
              <strong>{Math.round(d.confidence * 100)}% confidence</strong>
              <span>{d.confidence >= 0.95 ? "High" : "Needs review"}</span>
            </header>
            <div className="vs">
              <Card
                name={d.a_name}
                city={d.a_city}
                type={d.a_type}
                web={d.a_website}
                phone={d.a_phone}
                email={d.a_email}
                q={d.a_quality}
              />
              <p className="vs-lab">vs</p>
              <Card
                name={d.b_name}
                city={d.b_city}
                type={d.b_type}
                web={d.b_website}
                phone={d.b_phone}
                email={d.b_email}
                q={d.b_quality}
              />
            </div>
            <ul className="reasons">
              {d.reasons.map((r) => (
                <li key={r}>{r}</li>
              ))}
            </ul>
            {explain[d.id] && <p className="insight-line">{explain[d.id]}</p>}
            {status === "open" || status === "later" ? (
              <div className="actions">
                <button type="button" className="btn" onClick={() => why(d.id)}>
                  Explain
                </button>
                <button
                  type="button"
                  className="btn"
                  disabled={busy === d.id}
                  onClick={() => act(d.id, "later")}
                >
                  Review later
                </button>
                <button
                  type="button"
                  className="btn"
                  disabled={busy === d.id}
                  onClick={() => act(d.id, "separate")}
                >
                  Keep separate
                </button>
                <button
                  type="button"
                  className="btn primary"
                  disabled={busy === d.id}
                  onClick={() => act(d.id, "merge")}
                >
                  Merge
                </button>
              </div>
            ) : null}
          </article>
        ))
      )}
    </>
  );
}

function Card({
  name,
  city,
  type,
  web,
  phone,
  email,
  q,
}: {
  name: string;
  city: string;
  type: string;
  web: string;
  phone: string;
  email: string;
  q: number;
}) {
  return (
    <div className="panel inner">
      <h3>{name}</h3>
      <p className="meta">
        {type} · {city || "—"}
      </p>
      <p>{web || "No website"}</p>
      <p>{phone || "No phone"}</p>
      <p>{email || "No email"}</p>
      <QualityMeter score={q} />
    </div>
  );
}

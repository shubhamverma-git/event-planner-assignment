import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { api, type Org } from "../lib/api";
import {
  EmptyState,
  ErrorState,
  LoadingState,
  PageHeader,
  QualityMeter,
  StatusBadge,
} from "../components/ui";
import { loc, timeAgo, typeLabel } from "../lib/format";

export function OrgListPage({ type }: { type: "EVENT_PLANNER" | "VENUE" }) {
  const [params, setParams] = useSearchParams();
  const [rows, setRows] = useState<Org[]>([]);
  const [total, setTotal] = useState(0);
  const [err, setErr] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const page = Number(params.get("page") || "1");

  const qs = useMemo(() => {
    const q = new URLSearchParams(params);
    q.set("type", type);
    q.set("limit", "12");
    return q;
  }, [params, type]);

  useEffect(() => {
    api
      .orgs(qs)
      .then((r) => {
        setRows(r.results);
        setTotal(r.total);
      })
      .catch((e: Error) => setErr(e.message))
      .finally(() => setLoading(false));
  }, [qs]);

  function set(k: string, v: string) {
    const next = new URLSearchParams(params);
    if (v) next.set(k, v);
    else next.delete(k);
    next.delete("page");
    setParams(next);
  }

  const title = type === "VENUE" ? "Venues" : "Event planners";
  const exportType = type;
  const pages = Math.max(1, Math.ceil(total / 12));

  return (
    <>
      <PageHeader
        kicker="Directory"
        title={title}
        actions={
          <a className="btn primary" href={api.exportUrl(exportType)}>
            Export CSV
          </a>
        }
      />
      <div className="filters">
        <input
          placeholder="Search name, city, email…"
          defaultValue={params.get("q") || ""}
          onBlur={(e) => set("q", e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter")
              set("q", (e.target as HTMLInputElement).value);
          }}
        />
        <input
          placeholder="City"
          defaultValue={params.get("city") || ""}
          onBlur={(e) => set("city", e.target.value)}
        />
        <input
          placeholder="Category e.g. Wedding"
          defaultValue={params.get("category") || ""}
          onBlur={(e) => set("category", e.target.value)}
        />
        <label className="chk">
          <input
            type="checkbox"
            checked={params.get("hasEmail") === "true"}
            onChange={(e) => set("hasEmail", e.target.checked ? "true" : "")}
          />
          Has email
        </label>
        <label className="chk">
          <input
            type="checkbox"
            checked={params.get("hasWebsite") === "true"}
            onChange={(e) => set("hasWebsite", e.target.checked ? "true" : "")}
          />
          Has website
        </label>
        <select
          value={params.get("sort") || "updated_at"}
          onChange={(e) => set("sort", e.target.value)}
        >
          <option value="updated_at">Recently updated</option>
          <option value="quality_score">Data quality</option>
          <option value="business_name">Name</option>
          <option value="city">City</option>
        </select>
      </div>
      <p className="meta">{total} records</p>
      {err && <ErrorState message={err} />}
      {loading ? (
        <LoadingState />
      ) : rows.length === 0 ? (
        <EmptyState
          title="No matches"
          body="Widen filters or run an import from Sources."
        />
      ) : (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Business</th>
                <th>Contact</th>
                <th>Location</th>
                <th>{type === "VENUE" ? "Venue type" : "Services"}</th>
                <th>Website</th>
                <th>Phone</th>
                <th>Email</th>
                <th>Quality</th>
                <th>Updated</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((o) => (
                <tr key={o.id}>
                  <td>
                    <Link to={`/organizations/${o.id}`}>{o.business_name}</Link>
                    <div className="sub">
                      <StatusBadge>{typeLabel(o.type)}</StatusBadge> {o.source}
                    </div>
                  </td>
                  <td>{o.contact_name || "—"}</td>
                  <td>{loc(o.city, o.state)}</td>
                  <td>
                    {type === "VENUE"
                      ? o.venue_type || "—"
                      : (o.services || []).slice(0, 3).join(", ") || "—"}
                  </td>
                  <td>
                    {o.website ? (
                      <a href={o.website} target="_blank" rel="noreferrer">
                        Site
                      </a>
                    ) : (
                      "—"
                    )}
                  </td>
                  <td>{o.phone || "—"}</td>
                  <td>{o.email || "—"}</td>
                  <td>
                    <QualityMeter score={o.quality_score} />
                  </td>
                  <td>{timeAgo(o.updated_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <div className="pager">
        <button
          type="button"
          className="btn"
          disabled={page <= 1}
          onClick={() => set("page", String(page - 1))}
        >
          Previous
        </button>
        <span>
          {page} / {pages}
        </span>
        <button
          type="button"
          className="btn"
          disabled={page >= pages}
          onClick={() => set("page", String(page + 1))}
        >
          Next
        </button>
      </div>
    </>
  );
}

import { NavLink } from "react-router-dom";
import { useState, type ReactNode } from "react";

const links = [
  { to: "/", label: "Overview", end: true },
  { to: "/agent", label: "AI agent" },
  { to: "/planners", label: "Planners" },
  { to: "/venues", label: "Venues" },
  { to: "/duplicates", label: "Duplicates" },
  { to: "/imports", label: "Imports" },
  { to: "/automation", label: "Automation" },
  { to: "/crm", label: "CRM" },
  { to: "/sources", label: "Sources" },
  { to: "/roadmap", label: "Roadmap" },
];

export function AppShell({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="shell">
      <aside className={`rail ${open ? "open" : ""}`}>
        <div className="brand">
          <span className="mark" aria-hidden />
          <div>
            <strong>Meridian</strong>
            <span>Event intelligence</span>
          </div>
        </div>
        <nav>
          {links.map((l) => (
            <NavLink
              key={l.to}
              to={l.to}
              end={l.end}
              onClick={() => setOpen(false)}
            >
              {l.label}
            </NavLink>
          ))}
        </nav>
        <p className="rail-note">
          Authorized sources only. PartySlate live scrape is off.
        </p>
      </aside>
      <div className="main">
        <header className="topbar">
          <button
            className="menu"
            type="button"
            aria-label="Open menu"
            onClick={() => setOpen((v) => !v)}
          >
            Menu
          </button>
          <span className="env">Local MVP · SQLite</span>
        </header>
        {open && (
          <button
            className="scrim"
            type="button"
            aria-label="Close menu"
            onClick={() => setOpen(false)}
          />
        )}
        <div className="content">{children}</div>
      </div>
    </div>
  );
}

export function PageHeader({
  kicker,
  title,
  actions,
  children,
}: {
  kicker?: string;
  title: string;
  actions?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <div className="page-head">
      <div className="page-head-row">
        <div>
          {kicker && <p className="kicker">{kicker}</p>}
          <h1>{title}</h1>
        </div>
        {actions && <div className="actions">{actions}</div>}
      </div>
      {children}
    </div>
  );
}

export function EmptyState({ title, body }: { title: string; body: string }) {
  return (
    <div className="empty">
      <h3>{title}</h3>
      <p>{body}</p>
    </div>
  );
}

export function LoadingState() {
  return <div className="empty muted">Loading dataset…</div>;
}

export function ErrorState({ message }: { message: string }) {
  return (
    <div className="empty error">
      <h3>Something broke</h3>
      <p>{message}</p>
    </div>
  );
}

export function StatusBadge({
  children,
  tone = "neutral",
}: {
  children: ReactNode;
  tone?: string;
}) {
  return <span className={`badge ${tone}`}>{children}</span>;
}

export function QualityMeter({ score }: { score: number }) {
  const tone = score >= 80 ? "good" : score >= 50 ? "warn" : "bad";
  return (
    <span className={`q ${tone}`}>
      <span className="q-track">
        <i style={{ width: `${score}%` }} />
      </span>
      <em>{score}%</em>
    </span>
  );
}

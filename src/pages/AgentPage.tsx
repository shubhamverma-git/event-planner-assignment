import { useState } from "react";
import { Link } from "react-router-dom";
import { api, type AgentResponse } from "../lib/api";
import {
  ErrorState,
  LoadingState,
  PageHeader,
  QualityMeter,
  StatusBadge,
} from "../components/ui";
import { loc, typeLabel } from "../lib/format";

const STARTERS = [
  "Find wedding venues in Miami with websites",
  "Show duplicate candidates that need review",
  "Which records are missing websites or emails?",
];

export function AgentPage() {
  const [message, setMessage] = useState("");
  const [answer, setAnswer] = useState<AgentResponse | null>(null);
  const [history, setHistory] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function ask(nextMessage = message) {
    const prompt = nextMessage.trim();
    if (!prompt || loading) return;
    setLoading(true);
    setError(null);
    setMessage("");
    setHistory((current) => [...current, prompt]);
    try {
      setAnswer(await api.agent(prompt));
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "The agent could not complete that request.",
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <>
      <PageHeader kicker="Intelligence layer" title="Meridian AI agent">
        <p className="lede">
          Ask questions about your dataset. The agent uses deterministic tools
          first and never invents missing organization data.
        </p>
      </PageHeader>

      <section className="agent-layout">
        <div className="agent-main panel">
          <div className="agent-heading">
            <div>
              <StatusBadge tone="good">Ready</StatusBadge>
              <h2>Ask Meridian</h2>
            </div>
            <span className="meta">
              {answer?.provider || "Tool-assisted dataset agent"}
            </span>
          </div>
          <div className="agent-thread" aria-live="polite">
            {history.length === 0 && !loading && !answer && (
              <div className="agent-welcome">
                <span className="agent-orbit" aria-hidden="true">
                  ✦
                </span>
                <h3>Turn a question into a next action.</h3>
                <p>
                  Search organizations, inspect data health, and prioritize
                  cleanup from one place.
                </p>
              </div>
            )}
            {history.map((item, index) => (
              <div className="agent-turn" key={`${item}-${index}`}>
                <div className="agent-user">{item}</div>
                {index === history.length - 1 && loading && <LoadingState />}
              </div>
            ))}
            {error && <ErrorState message={error} />}
            {answer && !loading && (
              <div className="agent-result">
                <p className="agent-answer">{answer.answer}</p>
                {Object.keys(answer.parsed).some(
                  (key) => answer.parsed[key],
                ) && (
                  <div className="agent-filters">
                    <span className="meta">Tools used</span>
                    {Object.entries(answer.parsed)
                      .filter(([, value]) => value && value !== answer.parsed.q)
                      .map(([key, value]) => (
                        <span className="agent-chip" key={key}>
                          {key}: {String(value)}
                        </span>
                      ))}
                  </div>
                )}
                {answer.results.length > 0 && (
                  <div className="agent-records">
                    <div className="agent-records-head">
                      <h3>Relevant records</h3>
                      <span className="meta">Top {answer.results.length}</span>
                    </div>
                    {answer.results.map((record) => (
                      <Link
                        className="agent-record"
                        to={`/organizations/${record.id}`}
                        key={record.id}
                      >
                        <span>
                          <strong>{record.business_name}</strong>
                          <small>
                            {typeLabel(record.type)} ·{" "}
                            {loc(record.city, record.state)}
                          </small>
                        </span>
                        <QualityMeter score={record.quality_score} />
                      </Link>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
          <form
            className="agent-composer"
            onSubmit={(event) => {
              event.preventDefault();
              void ask();
            }}
          >
            <input
              aria-label="Ask the Meridian AI agent"
              value={message}
              onChange={(event) => setMessage(event.target.value)}
              placeholder="Ask about planners, venues, quality, or duplicates…"
            />
            <button
              className="btn primary"
              type="submit"
              disabled={!message.trim() || loading}
            >
              {loading ? "Thinking…" : "Ask agent"}
            </button>
          </form>
        </div>

        <aside className="agent-side panel">
          <p className="kicker">Suggested prompts</p>
          <div className="agent-suggestions">
            {STARTERS.map((starter) => (
              <button
                className="agent-suggestion"
                type="button"
                key={starter}
                onClick={() => {
                  setMessage(starter);
                  void ask(starter);
                }}
              >
                {starter}
                <span>→</span>
              </button>
            ))}
          </div>
          <div className="agent-note">
            <h3>Grounded by design</h3>
            <p>
              The agent reads Meridian's normalized records and review queues.
              External websites are never fetched by the agent.
            </p>
          </div>
          <Link className="btn" to="/sources">
            Review source policy
          </Link>
        </aside>
      </section>
    </>
  );
}

"use client";

import { useCallback, useEffect, useState } from "react";

type Brand = {
  id: string;
  name: string;
  aliases: string[];
  is_target: boolean;
  active: boolean;
};
type Prompt = { id: string; text: string; active: boolean };
type Model = { id: string; label: string; active: boolean };
type Run = {
  id: string;
  status: string;
  total: number;
  completed: number;
  failed: number;
  repetitions: number;
  created_at: string;
  error?: string;
};
type Response = {
  id: string;
  prompt_id: string;
  model_id: string;
  repetition: number;
  status: string;
  content?: string;
  error?: string;
};
type Summary = {
  valid: number;
  failed: number;
  brands: {
    id: string;
    name: string;
    is_target: boolean;
    mentions: number;
    visibility: number;
    share_of_voice: number;
    first_mention_rate: number;
    average_position: number | null;
  }[];
  models: { model: string; valid: number; visibility: number }[];
};
type Data = {
  brands: Brand[];
  prompts: Prompt[];
  models: Model[];
  runs: Run[];
  responses: Response[];
  summary: Summary | null;
  trends: {
    id: string;
    created_at: string;
    visibility: number;
    valid: number;
  }[];
};

const percentage = (value: number) => `${Math.round(value * 100)}%`;
const date = (value: string) =>
  new Intl.DateTimeFormat("de-CH", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));

export default function Dashboard() {
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [tab, setTab] = useState<"overview" | "answers" | "setup">("overview");
  const [selectedRun, setSelectedRun] = useState("");
  const [selectedAnswer, setSelectedAnswer] = useState<string | null>(null);
  const [repetitions, setRepetitions] = useState(3);
  const [newPrompt, setNewPrompt] = useState("");
  const [newBrand, setNewBrand] = useState("");
  const [newAliases, setNewAliases] = useState("");
  const [newModel, setNewModel] = useState("");
  const [newLabel, setNewLabel] = useState("");

  const refresh = useCallback(async () => {
    try {
      const response = await fetch(
        `/api/dashboard${selectedRun ? `?run=${encodeURIComponent(selectedRun)}` : ""}`,
        { cache: "no-store" },
      );
      const json = await response.json();
      if (!response.ok)
        throw new Error(json.error || "Could not load dashboard");
      setData(json);
      setError("");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    }
  }, [selectedRun]);

  useEffect(() => {
    refresh();
  }, [refresh]);
  useEffect(() => {
    if (!data?.runs.some((run) => run.status === "running")) return;
    const interval = setInterval(refresh, 3500);
    return () => clearInterval(interval);
  }, [data?.runs, refresh]);

  async function post(path: string, body: object) {
    setBusy(true);
    setError("");
    try {
      const response = await fetch(path, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const json = await response.json();
      if (!response.ok) throw new Error(json.error || "Request failed");
      await refresh();
      return true;
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
      return false;
    } finally {
      setBusy(false);
    }
  }

  const current = selectedRun
    ? data?.runs.find((run) => run.id === selectedRun)
    : data?.runs[0];
  const target = data?.summary?.brands.find((brand) => brand.is_target);
  const total =
    (data?.prompts.filter((p) => p.active).length || 0) *
    (data?.models.filter((m) => m.active).length || 0) *
    repetitions;
  const answer = data?.responses.find(
    (response) => response.id === selectedAnswer,
  );

  return (
    <div className="shell">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-mark">
            M<span>.</span>
          </div>
          <div>
            <strong>Modulos</strong>
            <small>Visibility Lab</small>
          </div>
        </div>
        <div className="side-label">WORKSPACE</div>
        <nav>
          <button
            className={tab === "overview" ? "active" : ""}
            onClick={() => setTab("overview")}
          >
            <span className="nav-icon">◫</span> Overview
          </button>
          <button
            className={tab === "answers" ? "active" : ""}
            onClick={() => setTab("answers")}
          >
            <span className="nav-icon">≡</span> Responses
          </button>
          <button
            className={tab === "setup" ? "active" : ""}
            onClick={() => setTab("setup")}
          >
            <span className="nav-icon">⚙</span> Configuration
          </button>
        </nav>
        <div className="side-bottom">
          <span className="status-dot" /> OpenRouter API benchmark
          <br />
          <small>via n8n · stored in Supabase</small>
        </div>
      </aside>
      <main className="main">
        <header className="topbar">
          <span>
            GTM ENGINEERING <span className="slash">/</span> BRAND INTELLIGENCE
          </span>
          <span className="top-pill">EU AI GOVERNANCE</span>
        </header>
        {error && (
          <div className="error-banner">
            {error}
            <button onClick={() => setError("")}>×</button>
          </div>
        )}
        {tab === "overview" && (
          <>
            <section className="page-head">
              <div>
                <div className="eyebrow">
                  VISIBILITY TRACKER <span className="eyebrow-line" />
                </div>
                <h1>
                  How visible is <em>Modulos?</em>
                </h1>
                <p>
                  Measure where AI models surface your brand in buyer questions
                  about AI governance.
                </p>
              </div>
              <div className="head-actions">
                <select
                  aria-label="Choose benchmark run"
                  value={selectedRun}
                  onChange={(event) => setSelectedRun(event.target.value)}
                >
                  <option value="">Latest run</option>
                  {data?.runs.map((run) => (
                    <option key={run.id} value={run.id}>
                      {date(run.created_at)} · {run.status}
                    </option>
                  ))}
                </select>
                <button
                  className="button-primary"
                  disabled={
                    busy || data?.runs[0]?.status === "running" || total === 0
                  }
                  onClick={async () => {
                    if (await post("/api/runs", { repetitions })) {
                      setSelectedRun("");
                      setTab("overview");
                    }
                  }}
                >
                  ↗ &nbsp; Run benchmark
                </button>
              </div>
            </section>
            <div className="run-strip">
              <span className="live-dot" />
              <strong>
                {current
                  ? current.status === "running"
                    ? "Benchmark running"
                    : current.status === "failed"
                      ? "Benchmark failed"
                      : "Latest benchmark"
                  : "Ready for first benchmark"}
              </strong>
              <span>
                {current
                  ? `${current.completed} / ${current.total} responses · ${date(current.created_at)}`
                  : `${total} planned responses across ${data?.models.filter((m) => m.active).length || 0} models`}
              </span>
              {current?.status === "running" && (
                <div className="progress">
                  <span
                    style={{
                      width: `${current.total ? (current.completed / current.total) * 100 : 0}%`,
                    }}
                  />
                </div>
              )}
            </div>
            <div className="metric-grid">
              <Metric
                label="BRAND VISIBILITY"
                value={target ? percentage(target.visibility) : "—"}
                detail={`${target?.mentions ?? 0} of ${data?.summary?.valid ?? 0} valid answers`}
                accent
              />
              <Metric
                label="SHARE OF VOICE"
                value={target ? percentage(target.share_of_voice) : "—"}
                detail="Among tracked brand mentions"
              />
              <Metric
                label="FIRST MENTION RATE"
                value={target ? percentage(target.first_mention_rate) : "—"}
                detail="Across valid answers"
              />
              <Metric
                label="AVG. POSITION"
                value={
                  target?.average_position
                    ? target.average_position.toFixed(1)
                    : "—"
                }
                detail="When Modulos is mentioned"
              />
            </div>
            <div className="content-grid">
              <section className="panel">
                <div className="panel-head">
                  <div>
                    <span className="section-kicker">
                      01 / COMPETITIVE LANDSCAPE
                    </span>
                    <h2>Brand visibility</h2>
                  </div>
                  <span className="subtle">
                    {data?.summary?.valid ?? 0} valid answers
                  </span>
                </div>
                <div className="brand-chart">
                  {data?.summary?.brands.map((brand) => (
                    <div className="brand-row" key={brand.id}>
                      <div className="brand-row-top">
                        <span>
                          {brand.name}
                          {brand.is_target && <small>YOU</small>}
                        </span>
                        <strong>{percentage(brand.visibility)}</strong>
                      </div>
                      <div className="bar-track">
                        <span
                          className={brand.is_target ? "target-bar" : ""}
                          style={{ width: `${brand.visibility * 100}%` }}
                        />
                      </div>
                    </div>
                  ))}
                  {!data?.summary && (
                    <div className="empty-small">
                      Your first benchmark will populate this comparison.
                    </div>
                  )}
                </div>
              </section>
              <section className="panel">
                <div className="panel-head">
                  <div>
                    <span className="section-kicker">02 / MODEL BREAKDOWN</span>
                    <h2>By AI model</h2>
                  </div>
                </div>
                <div className="model-list">
                  {data?.summary?.models.map((model) => (
                    <div className="model-row" key={model.model}>
                      <div>
                        <strong>
                          {data.models.find((item) => item.id === model.model)
                            ?.label || model.model}
                        </strong>
                        <small>{model.valid} valid answers</small>
                      </div>
                      <span>{percentage(model.visibility)}</span>
                    </div>
                  ))}
                  {!data?.summary && (
                    <div className="empty-small">
                      Model results appear after a run.
                    </div>
                  )}
                </div>
              </section>
            </div>
            <section className="panel trend-panel">
              <div className="panel-head">
                <div>
                  <span className="section-kicker">03 / VISIBILITY TREND</span>
                  <h2>Modulos over time</h2>
                </div>
                <span className="subtle">Completed runs</span>
              </div>
              <div className="trend-chart">
                {data?.trends.map((point) => (
                  <button
                    key={point.id}
                    onClick={() => setSelectedRun(point.id)}
                    title={`${date(point.created_at)} · ${percentage(point.visibility)} · ${point.valid} valid answers`}
                  >
                    <span className="trend-value">
                      {percentage(point.visibility)}
                    </span>
                    <span className="trend-bar">
                      <i
                        style={{
                          height: `${Math.max(5, point.visibility * 100)}%`,
                        }}
                      />
                    </span>
                    <small>
                      {new Intl.DateTimeFormat("de-CH", {
                        day: "2-digit",
                        month: "2-digit",
                      }).format(new Date(point.created_at))}
                    </small>
                  </button>
                ))}
                {!data?.trends.length && (
                  <div className="empty-small">
                    Complete a benchmark to establish the first data point.
                  </div>
                )}
              </div>
            </section>
            <section className="panel history">
              <div className="panel-head">
                <div>
                  <span className="section-kicker">04 / RUN HISTORY</span>
                  <h2>Past benchmarks</h2>
                </div>
              </div>
              <div className="history-list">
                {data?.runs.map((run) => (
                  <button key={run.id} onClick={() => setSelectedRun(run.id)}>
                    <span>{date(run.created_at)}</span>
                    <span className={`badge ${run.status}`}>{run.status}</span>
                    <span>
                      {run.completed} / {run.total} responses
                    </span>
                    <span className="arrow">↗</span>
                  </button>
                ))}
                {!data?.runs.length && (
                  <div className="empty-small">
                    No benchmarks yet. Run one to establish your baseline.
                  </div>
                )}
              </div>
            </section>
          </>
        )}
        {tab === "answers" && (
          <>
            <section className="page-head">
              <div>
                <div className="eyebrow">
                  RAW EVIDENCE <span className="eyebrow-line" />
                </div>
                <h1>
                  Model <em>responses.</em>
                </h1>
                <p>
                  Inspect original answers and failed requests behind each
                  metric.
                </p>
              </div>
            </section>
            <section className="panel">
              <div className="answer-list">
                {data?.responses.map((response) => (
                  <button
                    key={response.id}
                    onClick={() => setSelectedAnswer(response.id)}
                  >
                    <span className={`answer-status ${response.status}`} />{" "}
                    <strong>
                      {data.prompts.find((p) => p.id === response.prompt_id)
                        ?.text || "Prompt"}
                    </strong>
                    <small>
                      {data.models.find((m) => m.id === response.model_id)
                        ?.label || response.model_id}{" "}
                      · repeat {response.repetition}
                    </small>
                    <span className="arrow">↗</span>
                  </button>
                ))}
                {!data?.responses.length && (
                  <div className="empty-small">
                    No responses for this run yet.
                  </div>
                )}
              </div>
            </section>
          </>
        )}
        {tab === "setup" && (
          <>
            <section className="page-head">
              <div>
                <div className="eyebrow">
                  BENCHMARK DESIGN <span className="eyebrow-line" />
                </div>
                <h1>
                  Configure the <em>signal.</em>
                </h1>
                <p>
                  Neutral buyer questions help measure organic model mentions.
                </p>
              </div>
            </section>
            <div className="setup-grid">
              <section className="panel">
                <div className="panel-head">
                  <div>
                    <span className="section-kicker">01 / QUERIES</span>
                    <h2>Buyer prompts</h2>
                  </div>
                  <span className="count">
                    {data?.prompts.filter((p) => p.active).length || 0} active
                  </span>
                </div>
                <div className="config-list">
                  {data?.prompts.map((prompt) => (
                    <label key={prompt.id}>
                      <input
                        type="checkbox"
                        checked={prompt.active}
                        disabled={busy}
                        onChange={() =>
                          post("/api/config", {
                            kind: "prompt",
                            action: "toggle",
                            id: prompt.id,
                            active: !prompt.active,
                          })
                        }
                      />
                      <span>{prompt.text}</span>
                    </label>
                  ))}
                </div>
                <form
                  onSubmit={async (event) => {
                    event.preventDefault();
                    if (
                      await post("/api/config", {
                        kind: "prompt",
                        action: "add",
                        text: newPrompt,
                      })
                    )
                      setNewPrompt("");
                  }}
                >
                  <input
                    placeholder="Add a neutral buyer question"
                    value={newPrompt}
                    onChange={(event) => setNewPrompt(event.target.value)}
                  />
                  <button disabled={busy}>Add</button>
                </form>
              </section>
              <section className="panel">
                <div className="panel-head">
                  <div>
                    <span className="section-kicker">02 / ENTITIES</span>
                    <h2>Tracked brands</h2>
                  </div>
                  <span className="count">
                    {data?.brands.filter((b) => b.active).length || 0} active
                  </span>
                </div>
                <div className="config-list">
                  {data?.brands.map((brand) => (
                    <label key={brand.id}>
                      <input
                        type="checkbox"
                        checked={brand.active}
                        disabled={busy || brand.is_target}
                        onChange={() =>
                          post("/api/config", {
                            kind: "brand",
                            action: "toggle",
                            id: brand.id,
                            active: !brand.active,
                          })
                        }
                      />
                      <span>
                        {brand.name}
                        {brand.is_target && (
                          <small className="target-label">TARGET</small>
                        )}
                      </span>
                    </label>
                  ))}
                </div>
                <form
                  onSubmit={async (event) => {
                    event.preventDefault();
                    if (
                      await post("/api/config", {
                        kind: "brand",
                        action: "add",
                        name: newBrand,
                        aliases: newAliases,
                      })
                    ) {
                      setNewBrand("");
                      setNewAliases("");
                    }
                  }}
                >
                  <input
                    placeholder="Brand name"
                    value={newBrand}
                    onChange={(event) => setNewBrand(event.target.value)}
                  />
                  <input
                    placeholder="Aliases, comma separated"
                    value={newAliases}
                    onChange={(event) => setNewAliases(event.target.value)}
                  />
                  <button disabled={busy}>Add</button>
                </form>
              </section>
              <section className="panel">
                <div className="panel-head">
                  <div>
                    <span className="section-kicker">03 / PROVIDERS</span>
                    <h2>OpenRouter models</h2>
                  </div>
                  <span className="count">
                    {data?.models.filter((m) => m.active).length || 0} active
                  </span>
                </div>
                <div className="config-list">
                  {data?.models.map((model) => (
                    <label key={model.id}>
                      <input
                        type="checkbox"
                        checked={model.active}
                        disabled={busy}
                        onChange={() =>
                          post("/api/config", {
                            kind: "model",
                            action: "toggle",
                            id: model.id,
                            active: !model.active,
                          })
                        }
                      />
                      <span>
                        {model.label}
                        <small className="model-id">{model.id}</small>
                      </span>
                    </label>
                  ))}
                </div>
                <form
                  onSubmit={async (event) => {
                    event.preventDefault();
                    if (
                      await post("/api/config", {
                        kind: "model",
                        action: "add",
                        id: newModel,
                        label: newLabel,
                      })
                    ) {
                      setNewModel("");
                      setNewLabel("");
                    }
                  }}
                >
                  <input
                    placeholder="provider/model-id"
                    value={newModel}
                    onChange={(event) => setNewModel(event.target.value)}
                  />
                  <input
                    placeholder="Display label"
                    value={newLabel}
                    onChange={(event) => setNewLabel(event.target.value)}
                  />
                  <button disabled={busy}>Add</button>
                </form>
              </section>
              <section className="panel run-plan">
                <div className="panel-head">
                  <div>
                    <span className="section-kicker">04 / EXECUTION</span>
                    <h2>Run plan</h2>
                  </div>
                </div>
                <p>
                  Each active question is sent to each active model. Repeats
                  capture answer variation.
                </p>
                <label>
                  Repeats per prompt and model{" "}
                  <select
                    value={repetitions}
                    onChange={(event) =>
                      setRepetitions(Number(event.target.value))
                    }
                  >
                    {[1, 2, 3, 4, 5].map((n) => (
                      <option key={n} value={n}>
                        {n}
                      </option>
                    ))}
                  </select>
                </label>
                <div className="equation">
                  {data?.prompts.filter((p) => p.active).length || 0} prompts{" "}
                  <span>×</span>{" "}
                  {data?.models.filter((m) => m.active).length || 0} models{" "}
                  <span>×</span> {repetitions} repeats{" "}
                  <strong>= {total} calls</strong>
                </div>
                <button
                  className="button-primary"
                  disabled={
                    busy || data?.runs[0]?.status === "running" || total === 0
                  }
                  onClick={async () => {
                    if (await post("/api/runs", { repetitions })) {
                      setSelectedRun("");
                      setTab("overview");
                    }
                  }}
                >
                  ↗ &nbsp; Run benchmark
                </button>
                <small>Live API requests may incur OpenRouter charges.</small>
              </section>
            </div>
          </>
        )}
      </main>
      {answer && (
        <div
          className="drawer-backdrop"
          onClick={() => setSelectedAnswer(null)}
        >
          <div className="drawer" onClick={(event) => event.stopPropagation()}>
            <button
              className="drawer-close"
              onClick={() => setSelectedAnswer(null)}
            >
              ×
            </button>
            <span className="section-kicker">ORIGINAL MODEL OUTPUT</span>
            <h2>
              {data?.models.find((m) => m.id === answer.model_id)?.label ||
                answer.model_id}
            </h2>
            <div className="drawer-prompt">
              {data?.prompts.find((p) => p.id === answer.prompt_id)?.text}
            </div>
            <pre>{answer.status === "ok" ? answer.content : answer.error}</pre>
          </div>
        </div>
      )}
    </div>
  );
}

function Metric({
  label,
  value,
  detail,
  accent = false,
}: {
  label: string;
  value: string;
  detail: string;
  accent?: boolean;
}) {
  return (
    <div className={`metric ${accent ? "accent" : ""}`}>
      <div className="metric-label">
        {label}
        <span>↗</span>
      </div>
      <div className="metric-value">{value}</div>
      <div className="metric-detail">{detail}</div>
    </div>
  );
}

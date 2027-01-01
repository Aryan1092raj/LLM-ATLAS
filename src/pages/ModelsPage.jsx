import React, { useDeferredValue, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { fmtDate } from "../lib/format";
import HubSearch from "../components/HubSearch";
import { useQueryState } from "../components/queryState";
import { compareRegistryModels } from "../lib/registrySort.mjs";
import { huggingFaceFilesUrl, huggingFaceUrl } from "../lib/huggingFace";
import "./CalculatorPage.css";
import "./ModelsPage.css";

const PAGE_SIZE = 50;
const DEFAULTS = { q: "", task: "", tier: "", source: "", publisher: "", sort: "downloads", page: "1" };

const TIERS = {
  core: "Core",
  emerging: "New, last 90 days",
  community: "Community version",
  other: "Other"
};
const SOURCES = { huggingface: "Hugging Face", openrouter: "OpenRouter", ollama: "Ollama" };
const RELATIONS = { finetune: "Fine-tune of", quantized: "Quantized from", adapter: "Adapter for", merge: "Merge of" };
const SORTS = { downloads: ["Most downloads"], likes: ["Most likes"], newest: ["Newest"] };

const count = (n) => (n == null ? "—" : n.toLocaleString());

/** [[value, how many models], ...], most common first. */
function tally(values) {
  const counts = new Map();
  for (const v of values) counts.set(v, (counts.get(v) || 0) + 1);
  return [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
}

function useRegistry() {
  const [state, setState] = useState({ status: "loading" });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    setState({ status: "loading" });
    // The small file holds the default first page, so it can show while the full list downloads.
    if (!window.location.search) {
      fetch(`${process.env.PUBLIC_URL}/registry-snapshot.json`, { signal: controller.signal })
        .then((r) => r.json())
        .then(({ models, total }) => setState((s) => (s.status === "loading" ? { status: "ready", models, total } : s)))
        .catch(() => {});
    }
    (async () => {
      const response = await fetch(`${process.env.PUBLIC_URL}/registry.json`, { signal: controller.signal });
      // A host that serves the app for unknown paths answers a missing file with HTML.
      const isJson = response.headers.get("content-type")?.includes("json");
      if (response.status === 404 || (response.ok && !isJson)) return setState({ status: "missing" });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const registry = await response.json();
      if (!controller.signal.aborted) setState({ status: "ready", models: registry.models || [], updated: registry.generated_at });
    })().catch(() => {
      if (!controller.signal.aborted) setState({ status: "error" });
    });
    return () => controller.abort();
  }, [attempt]);
  return [state, () => setAttempt((n) => n + 1)];
}

export default function ModelsPage() {
  const [registry, retry] = useRegistry();
  return (
    <div className="section fx-fade">
      <header className="fx-rise">
        <h1>All models</h1>
        <p className="calc__lead">Every model we track, including community versions without a page of their own here.</p>
      </header>
      {registry.status === "loading" && <p className="calc__note" role="status">Loading the model list…</p>}
      {registry.status === "missing" && (
        <div className="bench-empty models__message">
          <strong>The model list is not available yet.</strong>
          <p>Models with prices and scores are on the <Link className="text-link" to="/">home page</Link>.</p>
        </div>
      )}
      {registry.status === "error" && (
        <div className="bench-empty models__message" role="alert">
          <strong>The model list did not load.</strong>
          <p>Check your connection and try again.</p>
          <button type="button" className="btn btn--accent" onClick={retry}>Retry</button>
        </div>
      )}
      {registry.status === "ready" && <Registry models={registry.models} total={registry.total} updated={registry.updated} />}
    </div>
  );
}

/** `total` is set while `models` holds only the first page: the controls wait for the full list. */
function Registry({ models, total, updated }) {
  const partial = total != null;
  const [value, update] = useQueryState(DEFAULTS);
  const { task, tier, source, publisher } = value;
  const sort = Object.hasOwn(SORTS, value.sort) ? value.sort : DEFAULTS.sort;
  const query = useDeferredValue(value.q.trim().toLowerCase());

  const options = useMemo(
    () => ({
      task: tally(models.map((m) => m.task)),
      tier: tally(models.map((m) => m.tier)),
      source: tally(models.flatMap((m) => m.sources)),
      publisher: tally(models.map((m) => m.publisher))
    }),
    [models]
  );

  const filtered = useMemo(() => {
    return models
      .filter(
        (m) =>
          (!task || m.task === task) &&
          (!tier || m.tier === tier) &&
          (!source || m.sources.includes(source)) &&
          (!publisher || m.publisher === publisher) &&
          (!query || m.id.toLowerCase().includes(query) || m.base_model?.toLowerCase().includes(query))
      )
      .sort((a, b) => compareRegistryModels(a, b, sort));
  }, [models, task, tier, source, publisher, query, sort]);

  const knownIds = useMemo(() => new Set(models.map((m) => m.id.toLowerCase())), [models]);

  const pages = Math.max(1, Math.ceil((total ?? filtered.length) / PAGE_SIZE));
  const page = Math.min(pages, Math.max(1, Math.floor(Number(value.page)) || 1));
  const start = (page - 1) * PAGE_SIZE;
  const rows = filtered.slice(start, start + PAGE_SIZE);

  const [showFilters, setShowFilters] = useState(false);
  const activeFilters = [task, tier, source, publisher].filter(Boolean).length;

  // A new filter starts at the first page.
  const change = (changes) => update({ ...changes, page: DEFAULTS.page });
  const goTo = (next) => {
    update({ page: String(next) });
    document.getElementById("models-count")?.scrollIntoView({ block: "center" });
  };

  const filter = (key, label, names = {}) => (
    <label className="calc__field">
      <span>{label}</span>
      <select className="select" disabled={partial} value={value[key]} onChange={(e) => change({ [key]: e.target.value })}>
        <option value="">Any</option>
        {options[key].map(([v, n]) => <option key={v} value={v}>{names[v] || v} ({count(n)})</option>)}
      </select>
    </label>
  );

  return (
    <>
      <section className={`calc__panel clay models-filters ${showFilters ? "is-open" : ""}`} aria-label="Filters">
        <label className="calc__field">
          <span>Search by name or base model</span>
          <span className="field">
            <input type="search" disabled={partial} placeholder="e.g. Qwen3" value={value.q} onChange={(e) => change({ q: e.target.value })} />
          </span>
        </label>
        <button type="button" className="btn models-filters__toggle" aria-expanded={showFilters} onClick={() => setShowFilters((s) => !s)}>
          {showFilters ? "Hide filters" : `Filters and sorting${activeFilters ? ` (${activeFilters} on)` : ""}`}
        </button>
        {filter("task", "Task")}
        {filter("tier", "Group", TIERS)}
        {filter("source", "Source", SOURCES)}
        {filter("publisher", "Publisher")}
        <label className="calc__field">
          <span>Sort by</span>
          <select className="select" disabled={partial} value={sort} onChange={(e) => change({ sort: e.target.value })}>
            {Object.entries(SORTS).map(([key, [label]]) => <option key={key} value={key}>{label}</option>)}
          </select>
        </label>
      </section>

      <p id="models-count" className="calc__note" aria-live="polite">
        {filtered.length
          ? `${count(start + 1)} to ${count(start + rows.length)} of ${count(total ?? filtered.length)} models${partial ? ". Loading the full list…" : ""}`
          : models.length ? "No model matches these filters. " : "The model list is empty."}
        {filtered.length !== models.length && (
          <> <button type="button" className="link-btn" onClick={() => update({ ...DEFAULTS, sort })}>Clear filters</button></>
        )}
      </p>

      {rows.length > 0 && (
        <div className="calc__results clay" role="region" aria-label="Model list" tabIndex={0}>
          <table className="calc__table models-table">
            <thead>
              <tr>
                <th scope="col">Model</th>
                <th scope="col">Task</th>
                <th scope="col">Group</th>
                <th scope="col">Licence</th>
                <th scope="col">Downloads</th>
                <th scope="col">Likes</th>
                <th scope="col">Created</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((m) => (
                <tr key={m.id}>
                  <td>
                    <ModelName model={m} />
                    <small>{m.sources.map((s) => SOURCES[s] || s).join(", ")}</small>
                    {m.sources.includes("huggingface") && (
                      <small>
                        <a className="text-link" href={huggingFaceFilesUrl(m.id)} target="_blank" rel="noreferrer" aria-label={`Download ${m.id} from Hugging Face`}>Download files</a>
                      </small>
                    )}
                    {m.base_model && <small>{RELATIONS[m.relation] || "Based on"} {m.base_model}</small>}
                  </td>
                  <td data-label="Task">{m.task}</td>
                  <td data-label="Group">{TIERS[m.tier] || m.tier}</td>
                  <td data-label="Licence">{m.license || "Not stated"}</td>
                  <td data-label="Downloads">{count(m.downloads)}</td>
                  <td data-label="Likes">{count(m.likes)}</td>
                  <td data-label="Created">{fmtDate(m.created_at) || "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {pages > 1 && (
        <nav className="models-pages" aria-label="Pages">
          <button type="button" className="btn" disabled={page === 1} onClick={() => goTo(page - 1)}>Previous</button>
          <span>Page {page} of {pages}</span>
          <button type="button" className="btn" disabled={partial || page === pages} onClick={() => goTo(page + 1)}>Next</button>
        </nav>
      )}
      {query.length > 1 && <HubSearch query={query} knownIds={knownIds} />}
      {updated && <p className="calc__note">List updated {fmtDate(updated)}.</p>}
    </>
  );
}

function ModelName({ model }) {
  if (model.page) return <Link className="calc__model" to={`/model/${encodeURIComponent(model.page)}`}>{model.id}</Link>;
  if (!model.sources.includes("huggingface")) return <span className="models-table__plain">{model.id}</span>;
  return (
    <a className="calc__model" href={huggingFaceUrl(model.id)} target="_blank" rel="noreferrer" aria-label={`${model.id} on Hugging Face`}>
      {model.id} <span aria-hidden="true">↗</span>
    </a>
  );
}

import React, { useMemo } from "react";
import { useSearchParams } from "react-router-dom";
import { blendedCost, pickHeadlineBenchmark } from "../lib/format";
import "./ModelBrowser.css";

const PAGE_SIZE = 12;

const FAMILY_FILTERS = [
  { id: "all", label: "All" },
  { id: "dense", label: "Dense" },
  { id: "moe", label: "MoE" },
  { id: "hybrid_attention_ssm", label: "Hybrid SSM" },
  { id: "looped", label: "Looped" },
  { id: "multimodal", label: "Multimodal" },
  { id: "unknown", label: "Unconfirmed" }
];

const score = (m) => pickHeadlineBenchmark(m.benchmarks) ?? -Infinity;
const cost = (m) => blendedCost(m) ?? Infinity;
const context = (m) => m.architecture_specs?.context_window ?? 0;
// Infinity - Infinity is NaN, so compare instead of subtracting.
const compare = (a, b) => (a === b ? 0 : a < b ? -1 : 1);
const byScore = (a, b) => compare(score(b), score(a));

const SORTS = {
  newest: { label: "Recently added", fn: (a, b) => compare(b._added_at || "", a._added_at || "") || byScore(a, b) },
  score: { label: "Highest Arena score", fn: byScore },
  price: { label: "Lowest price (25% in, 75% out)", fn: (a, b) => compare(cost(a), cost(b)) || byScore(a, b) },
  context: { label: "Largest context", fn: (a, b) => compare(context(b), context(a)) || byScore(a, b) },
  name: { label: "Name A–Z", fn: (a, b) => a.name.localeCompare(b.name) }
};

/**
 * Search, filters, sorting and paging over a list of models.
 * The state lives in the URL, so a filtered view can be shared and survives Back.
 */
export default function ModelBrowser({ models, renderItem }) {
  const [params, setParams] = useSearchParams();
  const q = params.get("q") || "";
  const family = params.get("family") || "all";
  const company = params.get("company") || "all";
  const sort = SORTS[params.get("sort")] ? params.get("sort") : "newest";
  const shown = Math.max(PAGE_SIZE, Number(params.get("show")) || 0);

  const update = (changes) =>
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        next.delete("show");
        for (const [key, value] of Object.entries(changes)) {
          if (value && value !== "all") next.set(key, value);
          else next.delete(key);
        }
        return next;
      },
      { replace: true, preventScrollReset: true }
    );

  const companies = useMemo(() => {
    const found = new Map();
    for (const m of models) {
      const c = found.get(m.companyKey) || { key: m.companyKey, name: m.companyName, count: 0 };
      c.count += 1;
      found.set(m.companyKey, c);
    }
    return [...found.values()].sort((a, b) => a.name.localeCompare(b.name));
  }, [models]);

  const filtered = useMemo(() => {
    const ql = q.trim().toLowerCase();
    return models
      .filter(
        (m) =>
          (family === "all" || m.family === family) &&
          (company === "all" || m.companyKey === company) &&
          (!ql || [m.name, m.companyName, ...(m.aliases || [])].some((s) => s.toLowerCase().includes(ql)))
      )
      .sort(SORTS[sort].fn);
  }, [models, q, family, company, sort]);

  const isFiltered = q || family !== "all" || company !== "all";

  return (
    <div className="browser">
      <div className="browser__controls clay">
        <div className="field browser__search">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
            <circle cx="11" cy="11" r="7" />
            <path d="M20 20l-4-4" />
          </svg>
          <input
            type="search"
            placeholder="Model or company"
            value={q}
            onChange={(e) => update({ q: e.target.value })}
            aria-label="Search models"
          />
        </div>
        {companies.length > 1 && <select
          className="select"
          value={company}
          onChange={(e) => update({ company: e.target.value })}
          aria-label="Filter by company"
        >
          <option value="all">All companies</option>
          {companies.map((c) => (
            <option key={c.key} value={c.key}>{c.name} ({c.count})</option>
          ))}
        </select>}
        <select
          className="select"
          value={sort}
          onChange={(e) => update({ sort: e.target.value })}
          aria-label="Sort models"
        >
          {Object.entries(SORTS).map(([id, s]) => (
            <option key={id} value={id}>{s.label}</option>
          ))}
        </select>
        <div className="browser__families" role="group" aria-label="Architecture family">
          {FAMILY_FILTERS.map((f) => (
            <button
              key={f.id}
              type="button"
              className={`filter-chip ${family === f.id ? "is-active" : ""}`}
              onClick={() => update({ family: f.id })}
              aria-pressed={family === f.id}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      <p className="browser__count" aria-live="polite">
        Showing {Math.min(shown, filtered.length)} of {filtered.length} models
        {isFiltered && (
          <button type="button" className="link-btn" onClick={() => update({ q: "", family: "all", company: "all" })}>
            Clear filters
          </button>
        )}
      </p>

      <div className="model-grid fx-scroll" role="list">
        {filtered.slice(0, shown).map((m) => (
          <div key={m.id} role="listitem">{renderItem(m)}</div>
        ))}
      </div>

      {filtered.length > shown && (
        <div className="browser__more">
          <button type="button" className="btn btn--accent" onClick={() => update({ show: String(shown + PAGE_SIZE * 2) })}>
            Show more models
          </button>
        </div>
      )}
    </div>
  );
}

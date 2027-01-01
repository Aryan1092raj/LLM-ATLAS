import React, { useContext, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { DataContext } from "../context/DataContext";
import { useRevealLive } from "../hooks/useReveal";
import useMeasurements from "../hooks/useMeasurements";
import { fmtDate, fmtPrice } from "../lib/format";
import { priceEvents } from "../lib/measurements";
import "./CalculatorPage.css";
import "./ChangelogPage.css";

const SOURCE_LABELS = {
  openrouter: "OpenRouter",
  huggingface: "HuggingFace Hub",
  leaderboard: "HF Open LLM Leaderboard",
  arena: "LMArena mirror",
  normalize: "Normalize + resolve",
  enrich: "Enrich (config.json, pricing)",
  registry: "Model registry"
};

export default function ChangelogPage() {
  const { data, companies, allModels } = useContext(DataContext);
  const measurements = useMeasurements();
  const [runs, setRuns] = useState(null);
  const [error, setError] = useState(null);

  useRevealLive([runs?.length]);

  useEffect(() => {
    let cancelled = false;
    fetch(`${process.env.PUBLIC_URL}/pipeline_runs.jsonl`, { cache: "no-store" })
      .then((r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.text();
      })
      .then((text) => {
        if (cancelled) return;
        const parsed = text
          .split("\n")
          .map((line) => line.trim())
          .filter(Boolean)
          .map((line) => {
            try { return JSON.parse(line); }
            catch { return null; }
          })
          .filter(Boolean)
          .reverse(); // newest first
        setRuns(parsed);
      })
      .catch((e) => !cancelled && setError(e.message));
    return () => { cancelled = true; };
  }, []);

  const days = useMemo(() => {
    const map = new Map();
    const at = (date) => {
      const day = date.slice(0, 10);
      if (!map.has(day)) map.set(day, { added: [], prices: [] });
      return map.get(day);
    };
    for (const m of allModels) if (m._added_at) at(m._added_at).added.push(m);
    for (const e of priceEvents(allModels, measurements).events) at(e.date).prices.push(e);
    return [...map].sort((a, b) => b[0].localeCompare(a[0]));
  }, [allModels, measurements]);

  return (
    <div className="section fx-fade changelog-page">
      <header className="fx-rise">
        <h1>Changelog</h1>
        <p className="changelog__lead">
          New models and price changes, by the day we recorded them. We track {allModels.length} models from {companies.length} companies.
          {data?.last_updated && ` Last updated ${fmtDate(data.last_updated)}.`}{" "}
          <a className="text-link" href="/feed.xml">RSS feed</a>
        </p>
      </header>

      <div className="changelog-days">
        {days.map(([day, { added, prices }], i) => (
          <details key={day} className="changelog-day clay" open={i === 0}>
            <summary>
              <h2>{fmtDate(day)}</h2>
              <span className="changelog-day__count">
                {[added.length && plural(added.length, "new model"), prices.length && plural(prices.length, "price change")].filter(Boolean).join(", ")}
              </span>
            </summary>
            {prices.length > 0 && (
              <section>
                <h3>Price changes</h3>
                <p className="calc__note">Input / output, USD per 1M tokens on OpenRouter. The percentage is the change in cost for 10M input and 2M output tokens.</p>
                <List items={prices} renderItem={({ model, before, after, percent }) => (
                  <li key={model.id}>
                    <ModelLink model={model} />
                    <span>{pricePair(before)} to {pricePair(after)}</span>
                    <strong className={percent < 0 ? "changelog__cut" : undefined}>{percent > 0 ? "+" : ""}{Math.round(percent)}%</strong>
                  </li>
                )} />
              </section>
            )}
            {added.length > 0 && (
              <section>
                <h3>New models</h3>
                <List items={added} renderItem={(m) => (
                  <li key={m.id}><ModelLink model={m} /><span>{m.companyName}</span></li>
                )} />
              </section>
            )}
          </details>
        ))}
      </div>

      <details className="changelog-logs">
        <summary><h2>Data pipeline logs</h2></summary>
        {error && <p className="calc__note">The logs could not be loaded: {error}</p>}
        {!runs && !error && <p className="calc__note">Loading logs…</p>}
        {runs?.length === 0 && <p className="calc__note">No pipeline runs recorded yet.</p>}
        {runs?.length > 0 && <div className="changelog-runs">{runs.map((r, i) => <RunRow key={i} run={r} />)}</div>}
      </details>
    </div>
  );
}

const LIST_SIZE = 10;
const plural = (n, noun) => `${n} ${noun}${n === 1 ? "" : "s"}`;
const pricePair = ([input, output]) => `${fmtPrice(input)} / ${fmtPrice(output)}`;

function ModelLink({ model }) {
  return <Link className="calc__model" to={`/model/${encodeURIComponent(model.id)}`}>{model.name}</Link>;
}

function List({ items, renderItem }) {
  const [all, setAll] = useState(false);
  return (
    <>
      <ul className="changelog-list">{(all ? items : items.slice(0, LIST_SIZE)).map(renderItem)}</ul>
      {!all && items.length > LIST_SIZE && (
        <button type="button" className="btn" onClick={() => setAll(true)}>Show all {items.length}</button>
      )}
    </>
  );
}

function RunRow({ run }) {
  const hasErrors = (run.errors || []).length > 0;
  return (
    <div className={`changelog-run ${hasErrors ? "changelog-run--err" : ""}`}>
      <div className="changelog-run__head">
        <span className="changelog-run__source">{SOURCE_LABELS[run.source] || run.source}</span>
        <span className="changelog-run__time">{fmtDate(run.started_at)} · {new Date(run.started_at).toUTCString().slice(17, 22)} UTC</span>
      </div>
      <div className="changelog-run__meta">
        <span><strong>{run.new_models_found || 0}</strong> new</span>
        <span><strong>{run.matched_to_existing || 0}</strong> matched to existing</span>
        <span>{seconds(run.started_at, run.finished_at)}</span>
      </div>
      {hasErrors && (
        <ul className="changelog-run__errors">
          {run.errors.map((e, i) => <li key={i}>{e}</li>)}
        </ul>
      )}
    </div>
  );
}

function seconds(start, end) {
  const s = Math.round((Date.parse(end) - Date.parse(start)) / 1000);
  return s > 0 ? `${s} s` : "under 1 s";
}

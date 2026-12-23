import React, { useContext, useMemo } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { DataContext } from "../context/DataContext";
import { useRevealLive } from "../hooks/useReveal";
import {
  fmtParams,
  fmtContext,
  fmtPrice,
  familyLabel,
  efficiencyScore,
  pickHeadlineBenchmark,
  blendedCost,
  disclosureLabel,
  fmtScore
} from "../lib/format";
import { comparePair, findPair, pairPath, topPairs } from "../lib/compare";
import ModelBrowser from "../components/ModelBrowser";
import ModelIcon from "../components/ModelIcon";
import ComparisonDiagram from "../components/ComparisonDiagram";
import BenchmarkRadar from "../components/BenchmarkRadar";
import CostBarChart from "../components/CostBarChart";
import ValueFrontierChart from "../components/ValueFrontierChart";
import EfficiencyScoreCard from "../components/EfficiencyScoreCard";
import "./ComparePage.css";

const MAX_SLOTS = 4;

export default function ComparePage() {
  const { allModels } = useContext(DataContext);
  const [params] = useSearchParams();
  const { pair: pairText } = useParams();
  const navigate = useNavigate();
  const pair = useMemo(() => pairText && findPair(pairText, allModels), [pairText, allModels]);
  const ids = useMemo(
    () => (pair ? pair.map((m) => m.id) : params.get("ids")?.split(",").filter(Boolean) ?? []),
    [pair, params]
  );

  useRevealLive([ids.join(",")]);

  const selected = useMemo(
    () => ids.map((id) => allModels.find((m) => m.id === id)).filter(Boolean),
    [ids, allModels]
  );

  const frontier = useMemo(() => valueFrontier(allModels), [allModels]);

  const efficiencyRanked = useMemo(() => {
    const scored = selected
      .map((m) => ({ m, e: efficiencyScore(m) }))
      .filter((x) => x.e != null)
      .sort((a, b) => b.e - a.e);
    return scored.map((x) => x.m);
  }, [selected]);

  const updateIds = (next) => {
    const query = new URLSearchParams(params);
    if (next.length) query.set("ids", next.join(","));
    else query.delete("ids");
    navigate({ pathname: "/compare", search: query.toString() }, { replace: true, preventScrollReset: true });
  };

  const toggle = (id) => {
    if (ids.includes(id)) {
      updateIds(ids.filter((x) => x !== id));
    } else if (ids.length < MAX_SLOTS) {
      updateIds([...ids, id]);
    }
  };

  const removeAt = (idx) => {
    const next = ids.filter((_, i) => i !== idx);
    updateIds(next);
  };

  const coverage = useMemo(() => {
    const total = allModels.length;
    let benchmarked = 0;
    for (const m of allModels) {
      if ((m.benchmarks || []).length > 0) benchmarked++;
    }
    return { total, benchmarked, pending: total - benchmarked };
  }, [allModels]);

  return (
    <div className="section fx-fade compare-page">
      <header className="fx-rise" style={{ marginBottom: 24 }}>
        <div className="compare-coverage">
          <span className="compare-coverage__chip">
            <strong>{coverage.total}</strong> models
          </span>
          <span className="compare-coverage__chip is-good">
            <strong>{coverage.benchmarked}</strong> benchmarked
          </span>
          <span
            className="compare-coverage__chip is-pending"
            title="Newly-released models often take weeks to accumulate Arena votes and Open LLM Leaderboard data."
          >
            <strong>{coverage.pending}</strong> benchmarks pending
          </span>
        </div>
        <h1 style={{ marginTop: 14 }}>{pair ? `${pair[0].name} vs ${pair[1].name}` : "Compare models"}</h1>
        <p style={{ color: "var(--clay-ink-soft)", marginTop: 6, maxWidth: 640 }}>
          {pair
            ? comparePair(...pair).join(" ")
            : `Pick up to ${MAX_SLOTS} models below to see architecture, raw benchmarks and pricing side by side.`}
        </p>
      </header>

      {selected.length > 0 && (
        <>
          <div className="clay clay--lg fx-rise compare-slots">
            <div className="compare-slot-grid">
              {Array.from({ length: MAX_SLOTS }).map((_, i) => {
                const m = selected[i];
                if (m) {
                  return (
                    <div key={m.id} className="compare-slot compare-slot--filled">
                      <button className="compare-slot__remove" onClick={() => removeAt(i)} aria-label={`Remove ${m.name}`}>×</button>
                      <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 6 }}>
                        <ModelIcon model={m} size={36} />
                        <div>
                          <div className="compare-slot__title">{m.name}</div>
                          <div className="compare-slot__org">{m.companyName}</div>
                        </div>
                      </div>
                      {frontier.has(m.id) && (
                        <span className="chip chip--ok" style={{ marginTop: 4 }}>Value frontier</span>
                      )}
                    </div>
                  );
                }
                return (
                  <div key={`empty-${i}`} className="compare-slot compare-slot--empty">
                    <span>Empty slot</span>
                  </div>
                );
              })}
            </div>
          </div>

          {selected.some((m) => m.disclosure === "open_weight") && (
          <section className="compare-section fx-rise" aria-labelledby="arch-head">
            <h2 id="arch-head" className="compare-section__title">Architecture</h2>
            <p className="compare-section__lede">
              Drawn from each model's published specs. Closed / undisclosed models show as a dashed block — no inventing.
            </p>
            <div className="compare-diagrams">
              {selected.map((m) => (
                <ComparisonDiagram
                  key={m.id}
                  model={m}
                />
              ))}
            </div>
          </section>
          )}

          {efficiencyRanked.length > 0 && (
          <section className="compare-section fx-rise" aria-labelledby="es-head">
            <h2 id="es-head" className="compare-section__title">Efficiency score</h2>
            <p className="compare-section__lede">
              benchmark score ÷ active parameters (in billions). Rewards sparse / efficient designs, not brute-force scale.
            </p>
            <div className="compare-efficiency">
              {efficiencyRanked.map((m, i) => (
                <EfficiencyScoreCard key={m.id} model={m} rank={i} total={efficiencyRanked.length} />
              ))}
            </div>
          </section>
          )}

          {unionBenchmarks(selected).length >= 3 && (
          <section className="compare-section fx-rise" aria-labelledby="bench-head">
            <h2 id="bench-head" className="compare-section__title">Benchmarks</h2>
            <p className="compare-section__lede">
              Radar of raw benchmark scores. Each axis is normalized to the best score in this selection.
            </p>
            <BenchmarkRadar models={selected} />
          </section>
          )}

          <section className="compare-section fx-rise" aria-labelledby="cost-head">
            <h2 id="cost-head" className="compare-section__title">Cost</h2>
            <p className="compare-section__lede">
              USD per 1M tokens, log scale. Blended = 25% input + 75% output. Latency isn't measured yet.
            </p>
            <CostBarChart models={selected} />
          </section>

          <section className="compare-section fx-rise" aria-labelledby="vf-head">
            <h2 id="vf-head" className="compare-section__title">Value frontier</h2>
            <p className="compare-section__lede">
              Pareto set over quality vs. cost. Circled points are undominated — nothing in the selection beats them on both axes.
            </p>
            <ValueFrontierChart models={selected} frontier={frontier} />
          </section>

          <section className="compare-section fx-rise" aria-labelledby="specs-head">
            <h2 id="specs-head" className="compare-section__title">Specs (raw)</h2>
            <p className="compare-section__lede">
              Every published field, no normalization. Numbers come straight from the source.
            </p>
            <CompareTable models={selected} frontier={frontier} />
          </section>
        </>
      )}

      <section style={{ marginTop: 24 }}>
        <h2 style={{ marginBottom: 16 }}>Pick models</h2>
        <ModelBrowser
          models={allModels}
          renderItem={(m) => (
            <PickerCard
              model={m}
              selected={ids.includes(m.id)}
              full={ids.length >= MAX_SLOTS && !ids.includes(m.id)}
              onToggle={toggle}
            />
          )}
        />
      </section>

      <section style={{ marginTop: 32 }}>
        <h2 style={{ marginBottom: 12 }}>Top models head to head</h2>
        <div className="compare-pairs">
          {topPairs(allModels).slice(0, 12).map(([a, b]) => (
            <Link key={pairPath(a, b)} className="chip" to={pairPath(a, b)}>{a.name} vs {b.name}</Link>
          ))}
        </div>
      </section>
    </div>
  );
}

function CompareTable({ models, frontier }) {
  return (
    <div className="clay" style={{ padding: 8, overflow: "auto" }}>
      <table className="compare-table">
        <thead>
          <tr>
            <th></th>
            {models.map((m) => (
              <th key={m.id}>
                <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                  <span className="model-name">{m.name}</span>
                  <span style={{ fontWeight: 400, color: "var(--clay-ink-faint)", fontSize: "0.8rem" }}>{m.companyName}</span>
                </div>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          <tr className="row-label"><td>Architecture</td>{models.map(() => <td key={Math.random()}></td>)}</tr>
          <tr>
            <td>Family</td>
            {models.map((m) => <td key={m.id}>{familyLabel(m.family)}</td>)}
          </tr>
          <tr>
            <td>Disclosure</td>
            {models.map((m) => <td key={m.id}>{disclosureLabel(m.disclosure)}</td>)}
          </tr>
          <tr>
            <td>Total params</td>
            {models.map((m) => <td key={m.id}>{fmtParams(m.architecture_specs?.params_total)}</td>)}
          </tr>
          <tr>
            <td>Active params</td>
            {models.map((m) => <td key={m.id}>{fmtParams(m.architecture_specs?.params_active)}</td>)}
          </tr>
          <tr>
            <td>Attention</td>
            {models.map((m) => <td key={m.id}>{m.architecture_specs?.attention_type ?? "—"}</td>)}
          </tr>
          <tr>
            <td>Context window</td>
            {models.map((m) => <td key={m.id}>{fmtContext(m.architecture_specs?.context_window)}</td>)}
          </tr>
          <tr>
            <td>License</td>
            {models.map((m) => <td key={m.id} style={{ fontSize: "0.85rem", color: "var(--clay-ink-soft)" }}>{m.architecture_specs?.license ?? "—"}</td>)}
          </tr>

          <tr className="row-label"><td>Derived metrics</td>{models.map((m) => <td key={m.id}></td>)}</tr>
          <tr>
            <td>Efficiency score</td>
            {models.map((m) => {
              const e = efficiencyScore(m);
              return <td key={m.id} style={{ fontFamily: "var(--font-mono)", fontWeight: 700 }}>{e != null ? e.toFixed(3) : "—"}</td>;
            })}
          </tr>
          <tr>
            <td>Headline score</td>
            {models.map((m) => {
              const h = pickHeadlineBenchmark(m.benchmarks || []);
              const bn = (m.benchmarks || []).find((b) => b.score === h)?.benchmark_name || "";
              return <td key={m.id} style={{ fontFamily: "var(--font-mono)", fontWeight: 700 }}>{h != null ? fmtScore(h, bn) : "—"}</td>;
            })}
          </tr>
          <tr>
            <td>On value frontier?</td>
            {models.map((m) => (
              <td key={m.id}>
                {frontier.has(m.id)
                  ? <span className="chip chip--ok">yes</span>
                  : <span className="chip">no</span>}
              </td>
            ))}
          </tr>

          <tr className="row-label"><td>Pricing (USD / 1M tokens)</td>{models.map((m) => <td key={m.id}></td>)}</tr>
          <tr>
            <td>Input</td>
            {models.map((m) => <td key={m.id} style={{ fontFamily: "var(--font-mono)" }}>{m.pricing?.[0] ? fmtPrice(m.pricing[0].input_price_per_m) : "—"}</td>)}
          </tr>
          <tr>
            <td>Output</td>
            {models.map((m) => <td key={m.id} style={{ fontFamily: "var(--font-mono)" }}>{m.pricing?.[0] ? fmtPrice(m.pricing[0].output_price_per_m) : "—"}</td>)}
          </tr>
          <tr>
            <td>Blended (25/75)</td>
            {models.map((m) => {
              const c = blendedCost(m);
              return <td key={m.id} style={{ fontFamily: "var(--font-mono)", fontWeight: 700 }}>{c != null ? `$${c.toFixed(3)}` : "—"}</td>;
            })}
          </tr>

          <tr className="row-label"><td>Benchmarks (raw)</td>{models.map((m) => <td key={m.id}></td>)}</tr>
          {unionBenchmarks(models).map((bn) => (
            <tr key={bn}>
              <td>{bn}</td>
              {models.map((m) => {
                const b = (m.benchmarks || []).find((x) => x.benchmark_name === bn);
                return (
                  <td key={m.id} style={{ fontFamily: "var(--font-mono)", fontWeight: 600 }}>
                    {b ? fmtScore(b.score, bn) : <span style={{ color: "var(--clay-ink-faint)" }}>—</span>}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function valueFrontier(models) {
  const pts = models
    .map((m) => ({ id: m.id, cost: blendedCost(m), quality: pickHeadlineBenchmark(m.benchmarks || []) }))
    .filter((p) => p.cost != null && p.quality != null);

  const frontier = new Set();
  for (const p of pts) {
    let dominated = false;
    for (const q of pts) {
      if (q === p) continue;
      if (q.cost <= p.cost && q.quality >= p.quality && (q.cost < p.cost || q.quality > p.quality)) {
        dominated = true;
        break;
      }
    }
    if (!dominated) frontier.add(p.id);
  }
  return frontier;
}

function unionBenchmarks(models) {
  const set = new Set();
  models.forEach((m) => (m.benchmarks || []).forEach((b) => set.add(b.benchmark_name)));
  return Array.from(set).sort();
}

function PickerCard({ model, selected, full, onToggle }) {
  return (
    <button
      type="button"
      className={`model-card picker ${selected ? "is-selected" : ""}`}
      onClick={() => onToggle(model.id)}
      disabled={full}
      aria-pressed={selected}
    >
      <div className="model-card__head">
        <div className="model-card__logo" aria-hidden="true">
          <ModelIcon model={model} size={44} />
        </div>
        {selected && <span className="chip chip--ok">Selected</span>}
      </div>
      <div>
        <h3 className="model-card__title">{model.name}</h3>
        <div className="model-card__org">{model.companyName}</div>
      </div>
    </button>
  );
}

import React, { lazy, useContext, useMemo, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { DataContext } from "../context/DataContext";
import { useRevealLive } from "../hooks/useReveal";
import {
  fmtParams,
  fmtContext,
  fmtPrice,
  familyLabel,
  BLEND_LABEL,
  fmtInterval,
  priceSource,
  radarBenchmarks,
  pickHeadlineBenchmark,
  blendedCost,
  disclosureLabel,
  fmtScore
} from "../lib/format";
import { compareIntervals, rankModels } from "../lib/rankings";
import { findPair, pairPath, summarize, topPairs } from "../lib/compare";
import ModelBrowser from "../components/ModelBrowser";
import ModelIcon from "../components/ModelIcon";
import KeyNumbers from "../components/KeyNumbers";
import ComparisonDiagram from "../components/ComparisonDiagram";
import LayerTowers from "../components/LayerTowers";
import WhenVisible from "../components/WhenVisible";
import "./ComparePage.css";

const BenchmarkRadar = lazy(() => import("../components/BenchmarkRadar"));
const CostBarChart = lazy(() => import("../components/CostBarChart"));
const ValueFrontierChart = lazy(() => import("../components/ValueFrontierChart"));

const MAX_SLOTS = 4;

export default function ComparePage() {
  const { allModels, findModel } = useContext(DataContext);
  const [params] = useSearchParams();
  const { pair: pairText } = useParams();
  const navigate = useNavigate();
  const pair = useMemo(() => pairText && findPair(pairText, allModels), [pairText, allModels]);
  const ids = useMemo(
    () => {
      // An old link can hold an id that is now an alias.
      const models = pair || (params.get("ids")?.split(",") ?? []).map(findModel).filter(Boolean);
      return [...new Set(models.map((m) => m.id))];
    },
    [pair, params, findModel]
  );

  useRevealLive([ids.join(",")]);

  const selected = useMemo(
    () => ids.map(findModel),
    [ids, findModel]
  );

  const frontier = useMemo(() => valueFrontier(allModels), [allModels]);
  const ties = useMemo(() => findTies(selected), [selected]);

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

  const [pickerOpen, setPickerOpen] = useState(selected.length < 2);
  const openPicker = () => {
    setPickerOpen(true);
    requestAnimationFrame(() => document.getElementById("pick-models").scrollIntoView());
  };
  // Two points make no chart; the table already holds the numbers.
  const pricedCount = selected.filter((m) => blendedCost(m) != null).length;
  const valueCount = selected.filter((m) => blendedCost(m) > 0 && pickHeadlineBenchmark(m.benchmarks || []) != null).length;

  return (
    <div className="section fx-fade compare-page">
      <header className="fx-rise" style={{ marginBottom: 24 }}>
        <h1>{pair ? `${pair[0].name} vs ${pair[1].name}` : "Compare models"}</h1>
        <p style={{ color: "var(--clay-ink-soft)", marginTop: 6, maxWidth: 640 }}>
          {selected.length > 1
            ? summarize(selected).join(" ") || "These models have too little published data to name a leader."
            : pairText && !pair
            ? "This link does not match two different models with a current price, an Arena score and a context window. Pick models below to compare them."
            : `Pick up to ${MAX_SLOTS} models to see prices, scores and specs side by side.`}
        </p>
      </header>

      {selected.length > 0 && (
        <>
          <div className="clay clay--lg fx-rise compare-slots">
            <div className="compare-slot-grid">
              {selected.map((m, i) => (
                <div key={m.id} className="compare-slot">
                  <button type="button" className="compare-slot__remove" onClick={() => removeAt(i)} aria-label={`Remove ${m.name}`}>
                    <svg width="12" height="12" viewBox="0 0 12 12" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true"><path d="M2 2l8 8M10 2l-8 8" /></svg>
                  </button>
                  <div className="compare-slot__head">
                    <ModelIcon model={m} size={36} />
                    <div>
                      <Link className="compare-slot__title" to={`/model/${encodeURIComponent(m.id)}`}>{m.name}</Link>
                      <div className="compare-slot__org">{m.companyName}</div>
                    </div>
                  </div>
                  <KeyNumbers model={m} />
                </div>
              ))}
              {selected.length < MAX_SLOTS && (
                <button type="button" className="compare-slot compare-slot--empty" onClick={openPicker}>Add a model</button>
              )}
            </div>
            <CopyLink key={ids.join(",")} path={pair ? pairPath(...pair, allModels) : `/compare?ids=${selected.map((m) => encodeURIComponent(m.id)).join(",")}`} />
          </div>

          <section className="compare-section" aria-labelledby="specs-head">
            <h2 id="specs-head" className="compare-section__title">Side by side</h2>
            {ties.length > 0 && (
              <p className="compare-section__lede">
                No clear lead, because the published intervals overlap: {ties.map(({ name, leader, others }) =>
                  selected.length > 2 ? `${name} (${[leader, ...others].map((m) => m.name).join(", ")})` : name
                ).join(", ")}.
              </p>
            )}
            <CompareTable models={selected} frontier={frontier} />
          </section>

          {selected.some((m) => m.disclosure === "open_weight") && (
          <section className="compare-section fx-rise" aria-labelledby="arch-head">
            <h2 id="arch-head" className="compare-section__title">Architecture</h2>
            <p className="compare-section__lede">
              Drawn from each model's published specs. Models with undisclosed specs show as a dashed block.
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

          {selected.some((m) => m.architecture_specs?.num_hidden_layers) && (
          <section className="compare-section fx-rise" aria-labelledby="layers-head">
            <h2 id="layers-head" className="compare-section__title">Layers in 3D</h2>
            <p className="compare-section__lede">One slab per layer, all on the same scale.</p>
            <LayerTowers models={selected} />
          </section>
          )}

          {selected.length > 1 && radarBenchmarks(selected).filter((name) => selected.every((m) => m.benchmarks?.some((b) => b.benchmark_name === name))).length >= 3 && (
          <section className="compare-section fx-rise" aria-labelledby="bench-head">
            <h2 id="bench-head" className="compare-section__title">Benchmarks</h2>
            <p className="compare-section__lede">
              Raw benchmark scores, each scaled to the best one in this selection. Arena category and agent boards are in the table above.
            </p>
            <WhenVisible height={480}><BenchmarkRadar models={selected} /></WhenVisible>
          </section>
          )}

          {pricedCount > 2 && (
          <section className="compare-section fx-rise" aria-labelledby="cost-head">
            <h2 id="cost-head" className="compare-section__title">Cost</h2>
            <p className="compare-section__lede">
              USD per 1M tokens, log scale. Blended = 25% input + 75% output. Latency isn't measured yet.
            </p>
            <WhenVisible height={360}><CostBarChart models={selected} /></WhenVisible>
          </section>
          )}

          {valueCount > 2 && (
          <section className="compare-section fx-rise" aria-labelledby="vf-head">
            <h2 id="vf-head" className="compare-section__title">Value frontier</h2>
            <p className="compare-section__lede">
              Quality against cost. Nothing in the selection beats a circled model on both.
            </p>
            <WhenVisible height={420}><ValueFrontierChart models={selected} frontier={frontier} /></WhenVisible>
          </section>
          )}
        </>
      )}

      <details id="pick-models" className="compare-picker" open={pickerOpen} onToggle={(e) => setPickerOpen(e.currentTarget.open)}>
        <summary><h2>{selected.length ? "Add or change models" : "Pick models"}</h2></summary>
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
      </details>

      <section style={{ marginTop: 32 }}>
        <h2 style={{ marginBottom: 12 }}>Top models head to head</h2>
        <div className="compare-pairs">
          {topPairs(allModels).slice(0, 12).map(([a, b]) => (
            <Link key={pairPath(a, b, allModels)} className="chip" to={pairPath(a, b, allModels)}>{a.name} vs {b.name}</Link>
          ))}
        </div>
      </section>
    </div>
  );
}

function CopyLink({ path }) {
  const [message, setMessage] = useState("");
  const copy = async () => {
    const url = window.location.origin + path;
    try {
      await navigator.clipboard.writeText(url);
      setMessage("Link copied.");
    } catch {
      setMessage(`Copying is blocked here. The link is ${url}`);
    }
  };
  return (
    <div className="compare-copy">
      <button type="button" className="btn" onClick={copy}>Copy link</button>
      <span role="status">{message}</span>
    </div>
  );
}

/** Boards where the best model's interval overlaps with others in the selection: [{ name, leader, others }]. */
function findTies(models) {
  return unionBenchmarks(models)
    .map((name) => {
      const [top, ...rest] = rankModels(models, name);
      const others = rest.filter((r) => compareIntervals(top.row, r.row) === "overlap").map((r) => r.model);
      return { name, leader: top?.model, others };
    })
    .filter((tie) => tie.others.length);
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
            {models.map((m) => <td key={m.id} style={{ fontSize: "0.85rem", color: "var(--clay-ink-soft)" }}>{m.architecture_specs?.license || "Not stated"}</td>)}
          </tr>

          <tr className="row-label"><td>Derived metrics</td>{models.map((m) => <td key={m.id}></td>)}</tr>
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
            <td>Blended ({BLEND_LABEL})</td>
            {models.map((m) => {
              const c = blendedCost(m);
              return <td key={m.id} style={{ fontFamily: "var(--font-mono)", fontWeight: 700 }}>{c != null ? `$${c.toFixed(3)}` : "—"}</td>;
            })}
          </tr>
          <tr>
            <td>Price source</td>
            {models.map((m) => <td key={m.id} className="compare-table__note">{priceSource(m.pricing?.[0])}</td>)}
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
                    {fmtInterval(b) && <small className="compare-table__note">{fmtInterval(b)}</small>}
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
        <div className="model-card__id">
          <h3 className="model-card__title">{model.name}</h3>
          <div className="model-card__org">{model.companyName}</div>
        </div>
        {selected && <span className="chip chip--ok">Selected</span>}
      </div>
    </button>
  );
}

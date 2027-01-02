import React, { useContext, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { DataContext } from "../context/DataContext";
import { INDIA_GST, fmtCost, fmtDate, fmtPrice, fmtRupees, pickHeadlineBenchmark, commonPriceSource, priceSource } from "../lib/format";
import { workloadCost } from "../lib/rankings";
import useMeasurements from "../hooks/useMeasurements";
import NumberField from "../components/NumberField";
import { useQueryState } from "../components/queryState";
import WorkloadFields, { describeTokenVolume, toAmount, toWorkload } from "../components/WorkloadFields";
import "./CalculatorPage.css";

const PAGE_SIZE = 15;
const MAX_SUGGESTIONS = 8;
// 10M input tokens, 8M of them the same context sent again.
const DEFAULT_USAGE = { input: "2", cached: "8", output: "2" };
const USAGE_PRESETS = [
  { id: "chat", label: "Chat assistant", detail: "Short conversations", value: { input: "1", cached: "0.5", output: "0.2" } },
  { id: "coding", label: "Coding on one repo", detail: "Repeated repo context", value: DEFAULT_USAGE },
  { id: "summaries", label: "Document summaries", detail: "Long reads, brief summaries", value: { input: "20", cached: "0", output: "1" } }
];
const SCORE_FLOORS = [0, 1150, 1250, 1350, 1450];
const CURRENCIES = [["usd", "US dollars"], ["inr", "Indian rupees"], ["inr-gst", "Indian rupees with 18% GST"]];
const DEFAULT_CURRENCY = { currency: "usd" };

export default function CalculatorPage() {
  const { allModels } = useContext(DataContext);
  const fx = useMeasurements()?.fx;
  const [{ currency }, setCurrency] = useQueryState(DEFAULT_CURRENCY);
  const rupeeRate = fx && { inr: fx.usd_inr, "inr-gst": fx.usd_inr * (1 + INDIA_GST) }[currency];
  const unitPrice = (n) => (rupeeRate && n ? fmtRupees(n * rupeeRate) : fmtPrice(n));
  const bill = (n) => (rupeeRate ? fmtRupees(n * rupeeRate) : fmtCost(n));
  const perMillion = `${rupeeRate ? "₹" : "$"}/M`;
  const [usage, setUsage] = useState(DEFAULT_USAGE);
  const selectedPreset = USAGE_PRESETS.find(({ value }) => Object.keys(value).every((key) => value[key] === usage[key]))?.id;
  const [requests, setRequests] = useState("");
  const workload = useMemo(() => toWorkload(usage), [usage]);
  const requestCount = toAmount(requests);
  const [floor, setFloor] = useState(0);
  const [search, setSearch] = useState("");
  const [pickedIds, setPickedIds] = useState([]);
  const [shown, setShown] = useState(PAGE_SIZE);

  const priced = useMemo(
    () =>
      allModels
        .filter((m) => m.pricing?.[0]?.input_price_per_m != null && m.pricing[0].output_price_per_m != null)
        .filter((m) => !m.pricing[0].delisted)
        // Zero means free or billed another way, such as per song, so there is no token cost to compare.
        .filter((m) => m.pricing[0].input_price_per_m > 0 || m.pricing[0].output_price_per_m > 0)
        .map((m) => ({ model: m, price: m.pricing[0], score: pickHeadlineBenchmark(m.benchmarks) })),
    [allModels]
  );

  const rows = useMemo(
    () =>
      priced
        // A model the user picked by hand is shown whatever its score.
        .filter((r) => (pickedIds.length ? pickedIds.includes(r.model.id) : !floor || r.score >= floor))
        .map((r) => ({ ...r, cost: workloadCost(r.model, workload) }))
        .sort((a, b) => a.cost - b.cost),
    [priced, workload, floor, pickedIds]
  );

  const query = search.trim().toLowerCase();
  const suggestions = query
    ? priced
        .filter(
          ({ model }) =>
            !pickedIds.includes(model.id) &&
            [model.name, model.companyName, model.id].some((s) => s.toLowerCase().includes(query))
        )
        .slice(0, MAX_SUGGESTIONS)
    : [];

  const pick = (id) => {
    setPickedIds((ids) => [...ids, id]);
    setSearch("");
  };

  const priceNote = commonPriceSource(rows.slice(0, shown).map((r) => r.price));

  return (
    <div className="section fx-fade calc">
      <header className="fx-rise">
        <h1>LLM cost calculator</h1>
        <p className="calc__lead">Enter your monthly token volume to see what each model would cost.</p>
      </header>

      <section className="calc__panel clay fx-rise" aria-label="Your usage">
        <div className="calc__presets" role="group" aria-label="Example workloads">
          {USAGE_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              className={`btn calc__preset${selectedPreset === preset.id ? " btn--accent" : ""}`}
              aria-pressed={selectedPreset === preset.id}
              onClick={() => setUsage(preset.value)}
            >
              <span>{preset.label}</span><small>{preset.detail}</small>
            </button>
          ))}
        </div>
        <WorkloadFields value={usage} update={(changes) => setUsage((prev) => ({ ...prev, ...changes }))} />
        <p className="calc__volume" aria-live="polite">{describeTokenVolume({ input: workload.input, output: workload.output })}</p>
        <p className="calc__note calc__volume-note">Estimate uses about 0.75 English words per token and 500 words per page. Code and other languages differ.</p>
        <NumberField label="Requests a month (optional)" value={requests} onChange={setRequests} />
        <label className="calc__field">
          <span>Minimum Arena ELO</span>
          <select
            className="select"
            value={floor}
            disabled={pickedIds.length > 0}
            onChange={(e) => setFloor(Number(e.target.value))}
          >
            {SCORE_FLOORS.map((s) => (
              <option key={s} value={s}>{s ? `${s}+` : "Any, including unrated"}</option>
            ))}
          </select>
        </label>
        {fx && (
          <label className="calc__field">
            <span>Currency</span>
            <select className="select" value={rupeeRate ? currency : "usd"} onChange={(e) => setCurrency({ currency: e.target.value })}>
              {CURRENCIES.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
            </select>
          </label>
        )}

        <div className="calc__picker">
          <label className="calc__field">
            <span>Only these models (optional)</span>
            <span className="field">
              <input
                type="search"
                placeholder="Type a model or company, e.g. Claude"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                onKeyDown={(e) => e.key === "Escape" && setSearch("")}
              />
            </span>
          </label>
          {query && (
            <div className="calc__chips" role="group" aria-label="Matching models">
              {suggestions.map(({ model }) => (
                <button key={model.id} type="button" className="chip" onClick={() => pick(model.id)}>
                  + {model.name}
                </button>
              ))}
              {!suggestions.length && <span className="calc__note">No model with a per-token price matches “{search}”. <Link className="text-link" to={`/models?q=${encodeURIComponent(search.trim())}`}>Search all models</Link></span>}
            </div>
          )}
          {pickedIds.length > 0 && (
            <div className="calc__chips" role="group" aria-label="Selected models">
              {priced
                .filter(({ model }) => pickedIds.includes(model.id))
                .map(({ model }) => (
                  <button
                    key={model.id}
                    type="button"
                    className="chip chip--accent"
                    aria-label={`Remove ${model.name}`}
                    onClick={() => setPickedIds((ids) => ids.filter((id) => id !== model.id))}
                  >
                    {model.name} ×
                  </button>
                ))}
              <button type="button" className="link-btn" onClick={() => setPickedIds([])}>Clear all</button>
            </div>
          )}
        </div>
      </section>

      <p className="calc__note" aria-live="polite">
        Showing {Math.min(shown, rows.length)} of {rows.length} models, cheapest first. Only models with a per-token price on OpenRouter can be costed.
        {priceNote && ` Prices: ${priceNote}.`}
        {workload.cached > 0 && " Models without a cache price are costed at the full input price."}
        {rupeeRate && ` Converted at ₹${fx.usd_inr} per dollar, the reference rate for ${fmtDate(fx.date)}. Your bank rate and fees will differ.`}
      </p>

      <div className="calc__results clay fx-rise" role="region" aria-label="Monthly cost by model" tabIndex={0}>
        <table className="calc__table calc__table--prices">
          <thead>
            <tr>
              <th scope="col">Model</th>
              <th scope="col">Arena ELO</th>
              <th scope="col">Input {perMillion}</th>
              <th scope="col">Cached {perMillion}</th>
              <th scope="col">Output {perMillion}</th>
              <th scope="col">Monthly cost</th>
            </tr>
          </thead>
          <tbody>
            {rows.slice(0, shown).map(({ model, price, score, cost }) => (
              <tr key={model.id}>
                <td>
                  <Link to={`/model/${encodeURIComponent(model.id)}`} className="calc__model">{model.name}</Link>
                  <small>{model.companyName}</small>
                </td>
                <td>{score == null ? "—" : Math.round(score)}</td>
                <td>{unitPrice(price.input_price_per_m)}</td>
                <td>{unitPrice(price.cache_read_price_per_m)}</td>
                <td>{unitPrice(price.output_price_per_m)}</td>
                <td>
                  <span className="calc__cost">{bill(cost)}</span>
                  {requestCount > 0 && <small>{bill(cost / requestCount)} per request</small>}
                  {workload.cached > 0 && price.cache_read_price_per_m == null && (
                    <small>No cache price</small>
                  )}
                  {priceSource(price) !== priceNote && <small>{priceSource(price)}</small>}
                </td>
              </tr>
            ))}
            {!rows.length && (
              <tr><td colSpan={6} className="calc__note">No models match. Lower the minimum score.</td></tr>
            )}
          </tbody>
        </table>
      </div>

      {workload.cached > 0 && (
        <p className="calc__note">Assumes every cached token is read from cache. Some providers also charge to store the context first, which is not included.</p>
      )}

      {rows.length > shown && (
        <div className="calc__more">
          <button type="button" className="btn btn--accent" onClick={() => setShown((n) => n + PAGE_SIZE * 2)}>
            Show more ({rows.length - shown} left)
          </button>
        </div>
      )}
    </div>
  );
}

import React, { useContext, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { DataContext } from "../context/DataContext";
import { fmtPrice, pickHeadlineBenchmark } from "../lib/format";
import "./CalculatorPage.css";

const PAGE_SIZE = 15;
const MAX_SUGGESTIONS = 8;
const SCORE_FLOORS = [0, 1150, 1250, 1350, 1450];

const toMillions = (text) => Math.max(0, Number(text) || 0);

export default function CalculatorPage() {
  const { allModels } = useContext(DataContext);
  const [input, setInput] = useState("10");
  const [output, setOutput] = useState("2");
  const [floor, setFloor] = useState(1150);
  const [search, setSearch] = useState("");
  const [pickedIds, setPickedIds] = useState([]);
  const [shown, setShown] = useState(PAGE_SIZE);

  const priced = useMemo(
    () =>
      allModels
        .filter((m) => m.pricing?.[0]?.input_price_per_m != null && m.pricing[0].output_price_per_m != null)
        .filter((m) => !m.pricing[0].delisted)
        .map((m) => ({ model: m, price: m.pricing[0], score: pickHeadlineBenchmark(m.benchmarks) })),
    [allModels]
  );

  const rows = useMemo(() => {
    const cost = ({ price }) =>
      toMillions(input) * price.input_price_per_m + toMillions(output) * price.output_price_per_m;
    return priced
      // A model the user picked by hand is shown whatever its score.
      .filter((r) => (pickedIds.length ? pickedIds.includes(r.model.id) : !floor || r.score >= floor))
      .map((r) => ({ ...r, cost: cost(r) }))
      .sort((a, b) => a.cost - b.cost);
  }, [priced, input, output, floor, pickedIds]);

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

  return (
    <div className="section fx-fade calc">
      <header className="fx-rise">
        <h1>LLM cost calculator</h1>
        <p className="calc__lead">Enter your monthly token volume to see what each model would cost.</p>
      </header>

      <section className="calc__panel clay fx-rise" aria-label="Your usage">
        <label className="calc__field">
          <span>Input tokens (millions / month)</span>
          <span className="field">
            <input type="number" min="0" inputMode="decimal" value={input} onChange={(e) => setInput(e.target.value)} />
          </span>
        </label>
        <label className="calc__field">
          <span>Output tokens (millions / month)</span>
          <span className="field">
            <input type="number" min="0" inputMode="decimal" value={output} onChange={(e) => setOutput(e.target.value)} />
          </span>
        </label>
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
              {!suggestions.length && <span className="calc__note">No priced model matches “{search}”.</span>}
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

      <div className="calc__results clay fx-rise">
        <table className="calc__table">
          <thead>
            <tr>
              <th scope="col">Model</th>
              <th scope="col">Arena ELO</th>
              <th scope="col">Input $/M</th>
              <th scope="col">Output $/M</th>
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
                <td>{fmtPrice(price.input_price_per_m)}</td>
                <td>{fmtPrice(price.output_price_per_m)}</td>
                <td className="calc__cost">${cost.toFixed(2)}</td>
              </tr>
            ))}
            {!rows.length && (
              <tr><td colSpan={5} className="calc__note">No models match. Lower the minimum score.</td></tr>
            )}
          </tbody>
        </table>
      </div>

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

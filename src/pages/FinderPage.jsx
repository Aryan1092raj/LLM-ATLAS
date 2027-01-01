import React, { useContext, useMemo } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { DataContext } from "../context/DataContext";
import ModelIcon from "../components/ModelIcon";
import { findModels, pairPath } from "../lib/compare";
import { disclosureLabel, fmtContext } from "../lib/format";
import "./CalculatorPage.css";

const SHOWN = 10;
const DEFAULTS = { budget: "50", input: "10", output: "2", context: "0", open: "" };
const CONTEXTS = [[0, "Any"], [128000, "128K+"], [200000, "200K+"], [1000000, "1M+"]];

const toNumber = (text) => Math.max(0, Number(text) || 0);

export default function FinderPage() {
  const { allModels } = useContext(DataContext);
  // The answers live in the URL, so a result can be shared.
  const [params, setParams] = useSearchParams();
  const value = (key) => params.get(key) ?? DEFAULTS[key];
  const update = (key, next) =>
    setParams(
      (prev) => {
        const query = new URLSearchParams(prev);
        if (next === DEFAULTS[key]) query.delete(key);
        else query.set(key, next);
        return query;
      },
      { replace: true, preventScrollReset: true }
    );

  const [budget, input, output, context, open] = Object.keys(DEFAULTS).map(value);
  const rows = useMemo(
    () =>
      findModels(allModels, {
        budget: toNumber(budget),
        input: toNumber(input),
        output: toNumber(output),
        minContext: toNumber(context),
        openOnly: Boolean(open)
      }),
    [allModels, budget, input, output, context, open]
  );

  const numberField = (key, label) => (
    <label className="calc__field">
      <span>{label}</span>
      <span className="field">
        <input type="number" min="0" inputMode="decimal" value={value(key)} onChange={(e) => update(key, e.target.value)} />
      </span>
    </label>
  );

  return (
    <div className="section fx-fade calc">
      <header className="fx-rise">
        <h1>Find a model for your budget</h1>
        <p className="calc__lead">Tell us what you can spend. We show the highest rated models that fit.</p>
      </header>

      <section className="calc__panel clay fx-rise" aria-label="Your needs">
        {numberField("budget", "Budget (USD / month)")}
        {numberField("input", "Input tokens (millions / month)")}
        {numberField("output", "Output tokens (millions / month)")}
        <label className="calc__field">
          <span>Context window</span>
          <select className="select" value={context} onChange={(e) => update("context", e.target.value)}>
            {CONTEXTS.map(([size, label]) => <option key={size} value={size}>{label}</option>)}
          </select>
        </label>
        <label className="calc__field">
          <span>Weights</span>
          <select className="select" value={open} onChange={(e) => update("open", e.target.value)}>
            <option value="">Open or closed</option>
            <option value="1">Open weights only</option>
          </select>
        </label>
      </section>

      <p className="calc__note" aria-live="polite">
        {rows.length ? `${rows.length} models fit. Best Arena score first.` : "Nothing fits. Raise the budget or lower the token volume."}
        {rows.length > 1 && (
          <> <Link className="link-btn" to={pairPath(rows[0].model, rows[1].model, allModels)}>Compare the top two</Link></>
        )}
      </p>

      {rows.length > 0 && (
        <ol className="finder clay">
          {rows.slice(0, SHOWN).map(({ model, score, cost }, i) => (
            <li key={model.id}>
              <Link className="finder__row" to={`/model/${encodeURIComponent(model.id)}`}>
                <span className="finder__rank" aria-hidden="true">{i + 1}</span>
                <ModelIcon model={model} size={36} />
                <span className="finder__name">
                  {model.name}
                  <small>
                    {model.companyName} · {fmtContext(model.architecture_specs.context_window)} context ·{" "}
                    {model.architecture_specs.disclosure === "open_weight" ? disclosureLabel("open_weight") : "Closed"}
                  </small>
                </span>
                <span className="finder__stat"><strong>{Math.round(score)}</strong><small>Arena</small></span>
                <span className="finder__stat"><strong>${cost.toFixed(2)}</strong><small>per month</small></span>
              </Link>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}

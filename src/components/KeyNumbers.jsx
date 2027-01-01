import React from "react";
import { BLEND_LABEL, blendedCost, fmtContext, fmtPrice, pickHeadlineBenchmark } from "../lib/format";
import "./KeyNumbers.css";

/** The numbers people choose a model by. `split` shows input and output prices apart. */
export default function KeyNumbers({ model, split = false }) {
  const score = pickHeadlineBenchmark(model.benchmarks || []);
  const cost = blendedCost(model);
  const context = model.architecture_specs?.context_window;
  const price = model.pricing?.[0];
  const perMillion = (value) => (cost == null ? "No current price" : fmtPrice(value));
  const rows = [
    ["Arena score", score == null ? "Not rated" : Math.round(score)],
    ...(split
      ? [["Input, per 1M tokens", perMillion(price?.input_price_per_m)], ["Output, per 1M tokens", perMillion(price?.output_price_per_m)]]
      : []),
    [`Blended price (${BLEND_LABEL})`, perMillion(cost)],
    ["Context window", context ? `${fmtContext(context)} tokens` : "Not published"]
  ];
  return (
    <dl className={`key-numbers ${split ? "key-numbers--wide" : ""}`}>
      {rows.map(([label, value]) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}

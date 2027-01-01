import React from "react";
import NumberField from "./NumberField";

export const WORKLOAD_DEFAULTS = { input: "10", output: "2", cached: "0" };

export const toAmount = (text) => {
  const n = Number(text);
  return Number.isFinite(n) ? Math.max(0, n) : 0;
};

/** The form asks for uncached and cached input apart; workloadCost takes `input` as their sum. */
export const toWorkload = ({ input, output, cached }) => ({
  input: toAmount(input) + toAmount(cached),
  output: toAmount(output),
  cached: toAmount(cached)
});

/** Monthly token inputs. `value` holds the typed text, `update` takes the changed keys. */
export default function WorkloadFields({ value, update }) {
  const { input, cached } = toWorkload(value);
  return (
    <>
      <NumberField label="Uncached input tokens (millions / month)" value={value.input} onChange={(input) => update({ input })} />
      <div>
        <NumberField label="Cached input tokens (millions / month)" value={value.cached} onChange={(cached) => update({ cached })} />
        {cached > 0 && <p className="calc__note">Context you send again, such as the same repo. Total input: {Number(input.toFixed(3))}M.</p>}
      </div>
      <NumberField label="Output tokens (millions / month)" value={value.output} onChange={(output) => update({ output })} />
    </>
  );
}

const compact = (n) => n.toLocaleString("en-US", { notation: "compact", maximumFractionDigits: 1 });

/** Plain-language size of a workload given in millions of tokens, at 0.75 words per token and 500 words per page. */
export function describeTokenVolume({ input, output }) {
  const describe = (millions, kind) => {
    if (!millions) return `No ${kind} tokens.`;
    const words = millions * 750000;
    const pages = Math.round(words / 500).toLocaleString("en-US");
    return `${compact(millions * 1e6)} ${kind} tokens is about ${compact(words)} words, or ${pages} pages.`;
  };
  return `${describe(input, "input")} ${describe(output, "output")}`;
}

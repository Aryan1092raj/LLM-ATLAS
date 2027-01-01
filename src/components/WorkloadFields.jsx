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

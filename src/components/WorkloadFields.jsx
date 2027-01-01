import React from "react";
import NumberField from "./NumberField";

export const WORKLOAD_DEFAULTS = { input: "10", output: "2", cached: "0" };

export const toAmount = (text) => {
  const n = Number(text);
  return Number.isFinite(n) ? Math.max(0, n) : 0;
};

export const toWorkload = ({ input, output, cached }) => ({
  input: toAmount(input),
  output: toAmount(output),
  cached: toAmount(cached)
});

/** Monthly token inputs. `value` holds the typed text, `update` takes the changed keys. */
export default function WorkloadFields({ value, update }) {
  const { input, cached } = toWorkload(value);
  return (
    <>
      <NumberField label="Input tokens (millions / month)" value={value.input} onChange={(input) => update({ input })} />
      <NumberField label="Output tokens (millions / month)" value={value.output} onChange={(output) => update({ output })} />
      <div>
        <NumberField label="Cached part of the input (millions / month)" value={value.cached} onChange={(cached) => update({ cached })} />
        {cached > input && <p className="calc__note" role="status">Counted as {input}M, the size of your input.</p>}
      </div>
    </>
  );
}

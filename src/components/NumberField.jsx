import React from "react";

/** Labelled amount input. `value` stays the typed text, so a half-typed number is kept. */
export default function NumberField({ label, value, onChange }) {
  return (
    <label className="calc__field">
      <span>{label}</span>
      <span className="field">
        <input type="number" min="0" step="any" inputMode="decimal" value={value} onChange={(e) => onChange(e.target.value)} />
      </span>
    </label>
  );
}

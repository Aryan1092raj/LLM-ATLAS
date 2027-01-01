import React from "react";
import useMeasurements from "../hooks/useMeasurements";
import { measurementRows, measurementsFor } from "../lib/measurements";
import "../pages/CalculatorPage.css";

/** Price history, Amazon Bedrock price and energy results of one model. Shows nothing without data. */
export default function Measurements({ model }) {
  const data = useMeasurements();
  return measurementRows(measurementsFor(model, data)).map(({ title, head, rows, note, source }) => (
    <section key={title}>
      <h2 style={{ marginBottom: 12 }}>{title}</h2>
      <div className="calc__results clay" role="region" aria-label={title} tabIndex={0}>
        <table className="calc__table">
          <thead><tr>{head.map((h) => <th key={h} scope="col">{h}</th>)}</tr></thead>
          <tbody>{rows.map((row) => <tr key={row[0]}>{row.map((cell, i) => <td key={head[i]}>{cell}</td>)}</tr>)}</tbody>
        </table>
      </div>
      <p className="calc__note">{note} <a className="text-link" href={source} target="_blank" rel="noopener noreferrer">Source</a></p>
    </section>
  ));
}

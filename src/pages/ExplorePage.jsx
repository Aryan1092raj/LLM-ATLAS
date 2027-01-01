import React, { useContext, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { DataContext } from "../context/DataContext";
import ModelMap from "../components/ModelMap";
import { blendedCost, familyLabel, fmtContext, fmtPrice, pickHeadlineBenchmark } from "../lib/format";
import { FAMILY_COLORS } from "../lib/palette";
import "./ExplorePage.css";

export default function ExplorePage() {
  const { allModels } = useContext(DataContext);
  const [company, setCompany] = useState("");

  // Free models have no place on a log price axis.
  const rows = useMemo(
    () =>
      allModels
        .map((model) => ({
          model,
          cost: blendedCost(model),
          score: pickHeadlineBenchmark(model.benchmarks),
          context: model.architecture_specs?.context_window
        }))
        .filter((r) => r.cost > 0 && r.score != null && r.context > 0)
        .sort((a, b) => b.score - a.score),
    [allModels]
  );
  const companies = useMemo(
    () => [...new Map(rows.map((r) => [r.model.companyKey, r.model.companyName]))].sort((a, b) => a[1].localeCompare(b[1])),
    [rows]
  );
  const shown = company ? rows.filter((r) => r.model.companyKey === company) : rows;

  return (
    <div className="section fx-fade">
      <h1>3D model map</h1>
      <p className="explore__lead">
        {rows.length} models placed by price, Arena score and context window. Good value sits high and to the cheap side.
      </p>

      <div className="clay clay--lg explore__stage">
        <div className="explore__bar">
          <label>
            Highlight
            <select className="select" value={company} onChange={(e) => setCompany(e.target.value)}>
              <option value="">All companies</option>
              {companies.map(([key, name]) => <option key={key} value={key}>{name}</option>)}
            </select>
          </label>
          <ul className="explore__legend" aria-label="Ball colors">
            {Object.entries(FAMILY_COLORS).map(([family, color]) => (
              <li key={family}><span style={{ background: color }} aria-hidden="true" />{familyLabel(family)}</li>
            ))}
          </ul>
        </div>
        <ModelMap rows={rows} highlight={company} />
      </div>

      <div className="explore__table">
        <table>
          <caption>Models on the map, best Arena score first</caption>
          <thead>
            <tr><th scope="col">Model</th><th scope="col">Arena</th><th scope="col">Blended price / 1M <small>(25% input, 75% output)</small></th><th scope="col">Context</th></tr>
          </thead>
          <tbody>
            {shown.map((r) => (
              <tr key={r.model.id}>
                <td><Link to={`/model/${encodeURIComponent(r.model.id)}`}>{r.model.name}</Link> <small>{r.model.companyName}</small></td>
                <td>{Math.round(r.score)}</td>
                <td>{fmtPrice(r.cost)}</td>
                <td>{fmtContext(r.context)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="explore__note">Price is 25% input plus 75% output, in USD.</p>
    </div>
  );
}

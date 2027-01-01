import React, { useContext, useMemo } from "react";
import { Link } from "react-router-dom";
import { DataContext } from "../context/DataContext";
import { RANKINGS, bestValue, rankModels } from "../lib/rankings";
import { fmtCost, fmtInterval, fmtScore, commonPriceSource, priceSource } from "../lib/format";
import ArenaCredit from "../components/ArenaCredit";
import WorkloadFields, { WORKLOAD_DEFAULTS, toWorkload } from "../components/WorkloadFields";
import { useQueryState } from "../components/queryState";

const DEFAULTS = { ...WORKLOAD_DEFAULTS, board: "overall" };

/** /rankings/value. Styles come from RankingsPage, which renders it. */
export default function ValueRanking() {
  const { allModels } = useContext(DataContext);
  const [value, update] = useQueryState(DEFAULTS);
  const board = Object.hasOwn(RANKINGS, value.board) ? value.board : "overall";
  const { benchmark } = RANKINGS[board];
  const { input, output, cached } = toWorkload(value);

  const rows = useMemo(() => bestValue(allModels, benchmark, { input, output, cached }), [allModels, benchmark, input, output, cached]);
  const hasScores = useMemo(() => rankModels(allModels, benchmark).length > 0, [allModels, benchmark]);
  const isEmptyWorkload = input + output === 0;

  const priceNote = commonPriceSource(rows.map((r) => r.model.pricing[0]));

  return (
    <div className="section fx-fade">
      <header className="fx-rise">
        <Link className="text-link" to="/rankings">All rankings</Link>
        <h1>Best value LLMs</h1>
        <p className="calc__lead">For every model here, no other model costs less and scores as high at your token volume. Cheapest first.</p>
      </header>

      <section className="calc__panel clay" aria-label="Your workload">
        <WorkloadFields value={value} update={update} />
        <label className="calc__field">
          <span>Ranking to use</span>
          <select className="select" value={board} onChange={(e) => update({ board: e.target.value })}>
            {Object.entries(RANKINGS).map(([slug, r]) => <option key={slug} value={slug}>{r.heading}</option>)}
          </select>
        </label>
      </section>

      <p className="calc__note" aria-live="polite">
        {isEmptyWorkload
          ? "Enter input or output tokens to see results."
          : rows.length
            ? `${rows.length} ${rows.length === 1 ? "model" : "models"} on the list. Prices: ${priceNote}.${cached > 0 ? " Models without a cache price are costed at the full input price." : ""}`
            : hasScores
              ? "No model on this board has a current price."
              : "This board has no scores in our data yet. Pick another one."}
      </p>

      {!isEmptyWorkload && rows.length > 0 && (
        <div className="calc__results clay" role="region" aria-label="Best value table" tabIndex={0}>
          <table className="calc__table">
            <thead>
              <tr>
                <th scope="col">Model</th>
                <th scope="col">Score<small>interval</small></th>
                <th scope="col">Monthly cost</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(({ model, row, cost }) => (
                <tr key={model.id}>
                  <td>
                    <Link to={`/model/${encodeURIComponent(model.id)}`} className="calc__model">{model.name}</Link>
                    <small>{model.companyName}</small>
                  </td>
                  <td><strong>{fmtScore(row.score, benchmark)}</strong><small>{fmtInterval(row) || "Not published"}</small></td>
                  <td>
                    <span className="calc__cost">{fmtCost(cost)}</span>
                    {priceSource(model.pricing[0]) !== priceNote && <small>{priceSource(model.pricing[0])}</small>}
                    {cached > 0 && model.pricing[0].cache_read_price_per_m == null && <small>No cache price</small>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <p className="calc__note">
        A small score gap may not be a real difference, above all when the intervals overlap. <ArenaCredit />
      </p>
    </div>
  );
}

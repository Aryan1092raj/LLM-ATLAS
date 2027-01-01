import React, { useContext, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { DataContext } from "../context/DataContext";
import { RANKINGS, bestValue, compareIntervals, rankModels, workloadCost } from "../lib/rankings";
import { BLEND_LABEL, blendedCost, fmtCost, fmtDate, fmtInterval, fmtPrice, fmtScore, commonPriceSource, priceSource } from "../lib/format";
import { downloadFile, toCsv } from "../lib/csv";
import ArenaCredit from "../components/ArenaCredit";
import ModelIcon from "../components/ModelIcon";
import WorkloadFields, { WORKLOAD_DEFAULTS, toWorkload } from "../components/WorkloadFields";
import { leaderSentence } from "../lib/answers";
import { useQueryState } from "../components/queryState";
import NotFoundPage from "./NotFoundPage";
import ValueRanking from "./ValueRanking";
import "./CalculatorPage.css";
import "./RankingsPage.css";

const PAGE_SIZE = 50;
const DEFAULTS = { price: "blended", ...WORKLOAD_DEFAULTS };

export default function RankingsPage() {
  const { slug } = useParams();
  if (!slug) return <RankingIndex />;
  if (slug === "value") return <ValueRanking />;
  if (!Object.hasOwn(RANKINGS, slug)) return <NotFoundPage />;
  return <Ranking key={slug} slug={slug} />;
}

function RankingIndex() {
  const { allModels } = useContext(DataContext);
  const boards = useMemo(
    () => Object.entries(RANKINGS).map(([slug, r]) => ({ slug, ...r, ranked: rankModels(allModels, r.benchmark) })),
    [allModels]
  );
  const value = useMemo(
    () => bestValue(allModels, RANKINGS.overall.benchmark, toWorkload(WORKLOAD_DEFAULTS)).slice(-3).reverse(),
    [allModels]
  );
  return (
    <div className="section fx-fade">
      <header className="fx-rise">
        <h1>LLM rankings</h1>
        <p className="calc__lead">Each ranking uses one Arena board. Scores from different boards are never mixed.</p>
      </header>
      <ul className="rank-index">
        {boards.map(({ slug, heading, benchmark, ranked }) => (
          <li key={slug}>
            <Link className="rank-index__card clay clay--hover" to={`/rankings/${slug}`}>
              <h2>{heading}</h2>
              <TopThree rows={ranked.slice(0, 3).map(({ model, row }) => [model, fmtScore(row.score, benchmark)])} />
              <span>{ranked.length ? `See all ${ranked.length} models` : "No scores yet"}</span>
            </Link>
          </li>
        ))}
        <li>
          <Link className="rank-index__card clay clay--hover" to="/rankings/value?list=frontier">
            <h2>Best value LLMs</h2>
            <TopThree rows={value.map(({ model, cost }) => [model, fmtCost(cost)])} />
            <span>Monthly cost for {WORKLOAD_DEFAULTS.input}M input and {WORKLOAD_DEFAULTS.output}M output tokens. No cheaper model scores as high.</span>
          </Link>
        </li>
      </ul>
      <p className="calc__note"><ArenaCredit /></p>
    </div>
  );
}

function TopThree({ rows }) {
  return (
    <ol className="rank-index__top">
      {rows.map(([model, value]) => (
        <li key={model.id}>
          <ModelIcon model={model} size={28} />
          <span className="rank-index__name">{model.name}</span>
          <strong>{value}</strong>
        </li>
      ))}
    </ol>
  );
}

function Ranking({ slug }) {
  const { benchmark, heading, topic } = RANKINGS[slug];
  const isAgents = slug === "agents";
  const { allModels } = useContext(DataContext);
  const [value, update] = useQueryState(DEFAULTS);
  const [showAll, setShowAll] = useState(false);

  const ranked = useMemo(() => {
    const list = rankModels(allModels, benchmark);
    return list.map((r) => ({
      ...r,
      // Equal scores share a rank.
      rank: list.findIndex((other) => other.row.score === r.row.score) + 1,
      noClearLead: r !== list[0] && compareIntervals(r.row, list[0].row) === "overlap"
    }));
  }, [allModels, benchmark]);

  const isWorkload = value.price === "workload";
  const workload = toWorkload(value);
  const priceOf = (model) => (isWorkload ? workloadCost(model, workload) : blendedCost(model));
  const rows = showAll ? ranked : ranked.slice(0, PAGE_SIZE);

  if (!ranked.length) {
    return (
      <div className="section fx-fade">
        <h1>{heading}</h1>
        <div className="bench-empty rank-empty">
          <strong>No scores on this board yet.</strong>
          <p>Our data has no published results for {topic}. <Link className="text-link" to="/rankings">See the other rankings</Link>.</p>
        </div>
      </div>
    );
  }

  const leader = ranked[0];
  const hasIntervals = fmtInterval(leader.row) != null;
  const overlapping = ranked.filter((r) => r.noClearLead).length;
  const published = ranked.map((r) => r.row.published_at).filter(Boolean).sort().pop();
  const { source_url: sourceUrl, fetched_at: fetchedAt } = leader.row;

  const exportRows = () =>
    rows.map(({ model, row, rank, noClearLead }) => ({
      rank,
      model_id: model.id,
      model: model.name,
      company: model.companyName,
      score: row.score,
      score_lower: row.score_lower ?? null,
      score_upper: row.score_upper ?? null,
      no_clear_lead: noClearLead,
      [isAgents ? "sessions" : "votes"]: row.sample_count ?? null,
      ...(isAgents && { cost_per_task_p50_usd: row.cost_per_task_p50 ?? null }),
      [isWorkload ? "workload_cost_usd_per_month" : "blended_price_usd_per_1m_tokens"]: priceOf(model),
      published_at: row.published_at ?? null,
      source_url: row.source_url ?? null,
      credit: "LMArena leaderboard dataset, CC BY 4.0"
    }));
  const fileName = `llm-ranking-${slug}`;
  const priceNote = commonPriceSource(rows.filter((r) => priceOf(r.model) != null).map((r) => r.model.pricing[0]));

  return (
    <div className="section fx-fade">
      <header className="fx-rise">
        <Link className="text-link" to="/rankings">All rankings</Link>
        <h1>{heading}</h1>
        <p className="calc__lead">
          {leaderSentence(ranked, topic, benchmark)}{" "}
          {isAgents
            ? "Ranked by score on the Arena agent board. This is its own scale and cannot be compared with Arena ELO."
            : `Ranked by Arena score for ${topic}, from people voting between two answers.`}
        </p>
      </header>

      <p className="rank-explain">
        {hasIntervals
          ? `A score is an estimate, and the interval is the range published with it. ${
              overlapping
                ? `${overlapping} ${overlapping === 1 ? "model has an interval that overlaps" : "models have intervals that overlap"} that of ${leader.model.name}. They are marked "No clear lead", because the data does not show which one is better.`
                : `No other model's interval overlaps that of ${leader.model.name}.`
            }`
          : "This data has no published interval for the top model, so we cannot say whether its lead is clear. Treat close scores as a tie."}
      </p>

      <section className="calc__panel clay" aria-label="Price shown">
        <label className="calc__field">
          <span>Price shown</span>
          <select className="select" value={isWorkload ? "workload" : "blended"} onChange={(e) => update({ price: e.target.value })}>
            <option value="blended">Blended price ({BLEND_LABEL})</option>
            <option value="workload">Monthly cost of my workload</option>
          </select>
        </label>
        {isWorkload && <WorkloadFields value={value} update={update} />}
      </section>

      <div className="rank-bar">
        <p className="calc__note" aria-live="polite">Showing {rows.length} of {ranked.length} models.{priceNote && ` Prices: ${priceNote}.`}</p>
        <div className="rank-bar__actions">
          <button type="button" className="btn" onClick={() => downloadFile(`${fileName}.csv`, toCsv(exportRows()), "text/csv;charset=utf-8")}>
            Download CSV
          </button>
          <button type="button" className="btn" onClick={() => downloadFile(`${fileName}.json`, JSON.stringify(exportRows(), null, 2), "application/json")}>
            Download JSON
          </button>
        </div>
      </div>

      <div className="calc__results clay" role="region" aria-label={`${heading} table`} tabIndex={0}>
        <table className="calc__table rank-table">
          <thead>
            <tr>
              <th scope="col">Rank</th>
              <th scope="col">Model</th>
              <th scope="col">Score<small>interval</small></th>
              <th scope="col">{isAgents ? "Sessions" : "Votes"}</th>
              {isAgents && <th scope="col">Cost per task<small>median</small></th>}
              <th scope="col">
                {isWorkload ? "Monthly cost" : "Blended $/M"}
                <small>{isWorkload ? "your workload" : BLEND_LABEL}</small>
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map(({ model, row, rank, noClearLead }) => {
              const price = priceOf(model);
              return (
                <tr key={model.id}>
                  <td>{rank}</td>
                  <td>
                    <Link to={`/model/${encodeURIComponent(model.id)}`} className="calc__model">{model.name}</Link>
                    <small>{model.companyName}</small>
                    {noClearLead && <span className="chip chip--warn rank-chip">No clear lead</span>}
                  </td>
                  <td><strong>{fmtScore(row.score, benchmark)}</strong><small>{fmtInterval(row) || "Not published"}</small></td>
                  <td>{row.sample_count == null ? "—" : row.sample_count.toLocaleString()}</td>
                  {isAgents && <td>{fmtCost(row.cost_per_task_p50)}</td>}
                  <td>
                    {price == null ? "No current price" : isWorkload ? fmtCost(price) : fmtPrice(price)}
                    {price != null && priceSource(model.pricing[0]) !== priceNote && <small>{priceSource(model.pricing[0])}</small>}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {rows.length < ranked.length && (
        <div className="calc__more">
          <button type="button" className="btn btn--accent" onClick={() => setShowAll(true)}>Show all {ranked.length}</button>
        </div>
      )}

      <p className="calc__note">
        {published ? `Published ${fmtDate(published)}. ` : `Publish date not stated, fetched ${fmtDate(fetchedAt)}. `}
        {sourceUrl && <><a className="text-link" href={sourceUrl} target="_blank" rel="noreferrer">Source data</a>. </>}
        <ArenaCredit />
      </p>
    </div>
  );
}

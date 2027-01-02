import React, { useContext, useMemo } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { DataContext } from "../context/DataContext";
import { BLEND_LABEL, blendedCost, fmtPrice } from "../lib/format";
import CountUp from "../components/CountUp";
import ModelBrowser from "../components/ModelBrowser";
import ModelCard from "../components/ModelCard";
import { NEAR_TOP_RANGE, RANKINGS, rankModels } from "../lib/rankings";
import Faq from "../components/Faq";
import ModelIcon from "../components/ModelIcon";
import "./HomePage.css";

const LIST_SIZE = 5;

function buildShortlists(models) {
  const rated = rankModels(models, RANKINGS.overall.benchmark)
    .map(({ model, row }) => ({ model, score: row.score, cost: blendedCost(model) }));
  if (!rated.length) return [];

  const showScore = (r) => Math.round(r.score);
  const showCost = (r) => fmtPrice(r.cost);
  return [
    { title: "Top rated", hint: "Arena ELO", rows: rated, show: showScore },
    {
      title: "Best value",
      hint: `Blended $/M (${BLEND_LABEL}), within ${NEAR_TOP_RANGE} ELO of the top. Prices come from OpenRouter.`,
      rows: rated
        // Zero means free or billed another way, such as per song.
        .filter((r) => r.cost > 0 &&r.score >= rated[0].score - NEAR_TOP_RANGE)
        .sort((a, b) => a.cost - b.cost),
      show: showCost
    },
    {
      title: "Top open weights",
      hint: "Arena ELO",
      rows: rated.filter((r) => r.model.architecture_specs?.disclosure === "open_weight"),
      show: showScore
    }
  ].map((list) => ({ ...list, rows: list.rows.slice(0, LIST_SIZE) }));
}

export default function HomePage() {
  const { allModels, companies } = useContext(DataContext);
  const [, setParams] = useSearchParams();
  const search = (e) => {
    e.preventDefault();
    const q = new FormData(e.currentTarget).get("q").trim();
    setParams(q ? { q } : {}, { preventScrollReset: true });
    document.getElementById("models").scrollIntoView();
  };
  const shortlists = useMemo(() => buildShortlists(allModels), [allModels]);
  const openCount = useMemo(
    () => allModels.filter((m) => m.architecture_specs?.disclosure === "open_weight").length,
    [allModels]
  );

  return (
    <div className="fx-fade">
      <section className="hero">
        <div className="hero__inner">
          <h1>Find the right LLM for your workload</h1>
          <p className="lead">
            Compare prices, Arena scores and context windows for {allModels.length} models.
          </p>
          <div className="hero__cta">
            <Link to="/compare" className="btn btn--accent">Compare models</Link>
            <Link to="/calculator" className="btn">Estimate my cost</Link>
          </div>
          <form className="hero__search" role="search" onSubmit={search}>
            <input className="field" type="search" name="q" placeholder="Model or company" aria-label="Search models" />
            <button type="submit" className="btn">Search</button>
          </form>
          <div className="hero__cta">
            <Link to="/finder" className="link-btn">Find one for my budget</Link>
            <Link to="/explore" className="link-btn">Explore in 3D</Link>
          </div>
        </div>

        <div className="hero__aside">
          <div className="layer-stack" aria-hidden="true">
            <div className="layer-stack__body">
              <span />
              <span />
              <span />
              <span />
            </div>
          </div>
          <div role="group" className="stats-strip fx-stagger" aria-label="Atlas overview">
            <Stat value={allModels.length} label="models" />
            <Stat value={companies.length} label="companies" />
            <Stat value={openCount} label="open weights" />
          </div>
        </div>
      </section>

      <section className="shortlists fx-scroll" aria-label="Recommended models">
        {shortlists.map((list) => (
          <div key={list.title} className="shortlist clay">
            <h2 className="shortlist__title">{list.title}</h2>
            <p className="shortlist__hint">{list.hint}</p>
            <ol className="shortlist__rows">
              {list.rows.map((row, i) => (
                <li key={row.model.id}>
                  <Link className="shortlist__row" to={`/model/${encodeURIComponent(row.model.id)}`}>
                    <span className="shortlist__rank" aria-hidden="true">{i + 1}</span>
                    <ModelIcon model={row.model} size={28} />
                    <span className="shortlist__name">
                      {row.model.name}
                      <small>{row.model.companyName}</small>
                    </span>
                    <strong className="shortlist__value">{list.show(row)}</strong>
                  </Link>
                </li>
              ))}
            </ol>
          </div>
        ))}
      </section>

      <section id="models" className="catalogue">
        <h2>All models</h2>
        <ModelBrowser models={allModels} renderItem={(m) => <ModelCard model={m} />} />
      </section>

      <Faq />
    </div>
  );
}

function Stat({ value, label }) {
  return (
    <div className="stats-strip__item">
      <div className="stats-strip__num"><CountUp value={value} /></div>
      <div className="stats-strip__label">{label}</div>
    </div>
  );
}

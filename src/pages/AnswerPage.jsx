import React, { useContext, useMemo } from "react";
import { Link } from "react-router-dom";
import ArenaCredit from "../components/ArenaCredit";
import { DataContext } from "../context/DataContext";
import { ANSWER_PAGES, answerFor } from "../lib/answers";
import useMeasurements from "../hooks/useMeasurements";
import { fmtDate } from "../lib/format";
import "./CalculatorPage.css";

export default function AnswerPage({ path }) {
  const { allModels, data } = useContext(DataContext);
  const measurements = useMeasurements();
  const answer = useMemo(() => answerFor(path, allModels, measurements), [path, allModels, measurements]);
  return (
    <div className="section fx-fade calc">
      <header className="fx-rise">
        <h1>{ANSWER_PAGES[path].heading}</h1>
        <p className="calc__lead">{answer ? answer.lead : measurements === undefined ? "Loading…" : "Our data cannot answer this right now."}</p>
      </header>
      {answer && (
        <>
          <p><Link className="text-link" to={answer.tool[0]}>{answer.tool[1]}</Link></p>
          <div className="calc__results clay" role="region" aria-label={ANSWER_PAGES[path].heading} tabIndex={0}>
            <table className="calc__table">
              <thead>
                <tr>{answer.head.map((h) => <th key={h} scope="col">{h}</th>)}</tr>
              </thead>
              <tbody>
                {answer.rows.map(({ model, cells }, row) => (
                  <tr key={`${model.id} ${row}`}>
                    <td>
                      <Link to={`/model/${encodeURIComponent(model.id)}`} className="calc__model">{model.name}</Link>
                      <small>{model.companyName}</small>
                    </td>
                    {cells.map((cell, i) => <td key={answer.head[i + 1]}>{cell}</td>)}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {answer.notes.map((note) => <p key={note} className="calc__note">{note}</p>)}
          <p className="calc__note">Data updated {fmtDate(data.last_updated)}.{data.live_prices_fetched_at && <> Prices fetched {new Date(data.live_prices_fetched_at).toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short" })}.</>} {answer.arena !== false && <ArenaCredit />}</p>
        </>
      )}
    </div>
  );
}

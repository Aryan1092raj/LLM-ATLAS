import React from "react";
import { fmtDate, fmtInterval, fmtScore } from "../lib/format";

function pct(score, name) {
  // Normalize to 0-1 for bar width
  if (/arena[-_ ]?elo/i.test(name)) return Math.max(0, Math.min(1, (score - 1000) / 400));
  return Math.max(0, Math.min(1, score > 1 ? score / 100 : score));
}

export default function BenchmarksTable({ benchmarks }) {
  if (!benchmarks || benchmarks.length === 0) {
    return (
      <div className="bench-empty fx-fade">
        <strong>Benchmarks pending.</strong>
        <p style={{ marginTop: 8, color: "var(--clay-ink-faint)", fontSize: "0.9rem" }}>
          This model hasn't accumulated enough independent evaluations yet. The backfill pipeline will pick it up as Arena/HF-leaderboard data arrives.
        </p>
      </div>
    );
  }

  const sorted = [...benchmarks].sort((a, b) => b.score - a.score);

  return (
    <div className="clay clay--sm" style={{ padding: 8, overflowX: "auto" }} role="region" aria-label="Benchmark scores" tabIndex={0}>
      <table className="bench-table">
        <thead>
          <tr>
            <th scope="col">Benchmark</th>
            <th scope="col">Score</th>
            <th scope="col">Interval</th>
            <th scope="col">Votes</th>
            <th scope="col">Published</th>
            <th scope="col">Source</th>
          </tr>
        </thead>
        <tbody>
          {sorted.map((b) => (
            <tr key={b.benchmark_name}>
              <td><strong>{b.benchmark_name}</strong></td>
              <td>
                <span className="bench-table__score">{fmtScore(b.score, b.benchmark_name)}</span>
                {b.benchmark_name !== "Arena-Agent" && (
                  <span
                    className="bench-table__score-bar"
                    style={{ width: `${pct(b.score, b.benchmark_name) * 100}%` }}
                    aria-hidden="true"
                  />
                )}
              </td>
              <td className="bench-table__note">{fmtInterval(b) || "—"}</td>
              <td className="bench-table__note">
                {b.sample_count == null ? "—" : b.sample_count.toLocaleString()}
                {b.sample_count != null && b.benchmark_name === "Arena-Agent" && " sessions"}
              </td>
              <td className="bench-table__note">{fmtDate(b.published_at) || "—"}</td>
              <td>
                <a href={b.source_url} target="_blank" rel="noreferrer" style={{ color: "var(--clay-accent)", textDecoration: "underline" }}>
                  {b.source}
                </a>
                <small className="bench-table__fetched">fetched {fmtDate(b.fetched_at)}</small>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

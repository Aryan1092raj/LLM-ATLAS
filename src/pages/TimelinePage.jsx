import React, { useContext, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { DataContext } from "../context/DataContext";
import { useRevealLive } from "../hooks/useReveal";
import { modelDate } from "../data/timelineSeed";
import {
  fmtParams,
  fmtContext,
  fmtDate,
  familyLabel,
  pickHeadlineBenchmark,
  fmtScore
} from "../lib/format";
import { FAMILY_COLORS, FAMILY_COLORS_FALLBACK as DOT_COLOR_FALLBACK } from "../lib/palette";
import "./FamiliesPage.css";

const LANE_ORDER = ["dense", "moe", "hybrid_attention_ssm", "looped", "multimodal", "unknown"];

export default function TimelinePage() {
  const { allModels } = useContext(DataContext);
  const navigate = useNavigate();
  const [hidden, setHidden] = useState(() => new Set());
  const [hover, setHover] = useState(null); // { model, x, y }

  useRevealLive([allModels.length, hidden.size]);

  const points = useMemo(() => {
    const out = [];
    for (const m of allModels) {
      const dated = modelDate(m);
      if (dated) out.push({ model: m, ...dated, ts: Date.parse(dated.date) });
    }
    out.sort((a, b) => a.ts - b.ts);
    return out;
  }, [allModels]);

  const { minTs, maxTs, yearTicks } = useMemo(() => {
    if (!points.length) return { minTs: 0, maxTs: 0, yearTicks: [] };
    const min = points[0].ts;
    const max = points[points.length - 1].ts;
    const minYear = new Date(min).getUTCFullYear();
    const maxYear = new Date(max).getUTCFullYear();
    const ticks = [];
    for (let y = minYear; y <= maxYear; y++) {
      const ts = Date.UTC(y, 0, 1);
      if (ts >= min) ticks.push({ year: y, ts });
    }
    return { minTs: min, maxTs: max, yearTicks: ticks };
  }, [points]);

  const span = Math.max(maxTs - minTs, 1);
  const laneHeight = 88;
  const padLeft = 190;
  const padRight = 24;

  const xPct = (ts) => ((ts - minTs) / span) * 100;

  const lanes = useMemo(() => {
    const map = new Map();
    for (const fam of LANE_ORDER) {
      map.set(fam, []);
    }
    for (const p of points) {
      if (!map.has(p.model.family)) continue;
      map.get(p.model.family).push(p);
    }
    return map;
  }, [points]);

  const months = useMemo(() => {
    const map = new Map();
    for (const p of [...points].reverse()) {
      if (hidden.has(p.model.family)) continue;
      const month = p.date.slice(0, 7);
      if (!map.has(month)) map.set(month, []);
      map.get(month).push(p);
    }
    return [...map];
  }, [points, hidden]);

  const showTooltip = (e, point) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const grid = e.currentTarget.closest(".timeline-grid").getBoundingClientRect();
    const above = rect.top - grid.top > grid.height / 2;
    setHover({
      point,
      above,
      x: Math.max(130, Math.min(rect.left - grid.left + rect.width / 2, grid.width - 130)),
      y: above ? rect.top - grid.top - 8 : rect.bottom - grid.top + 8
    });
  };

  const toggle = (fam) => {
    setHidden((prev) => {
      const next = new Set(prev);
      if (next.has(fam)) next.delete(fam);
      else next.add(fam);
      return next;
    });
  };

  return (
    <div className="section fx-fade timeline-page">
      <header className="fx-rise">
        <h1>Architecture evolution</h1>
        <p style={{ color: "var(--clay-ink-soft)", marginTop: 6, maxWidth: 720 }}>
          {points.length} of {allModels.length} models have a date we can back up. Without a release date, we use the day
          Hugging Face or OpenRouter first listed the model, which can be later.
          <span className="timeline-key"> Solid dots are release dates, hollow dots are first listings.</span>
        </p>
        <p style={{ color: "var(--clay-ink-soft)", marginTop: 6, maxWidth: 720 }}>
          Dense models came first. MoE went mainstream in late 2023, hybrid attention and long context
          followed in 2024, and small looped models in 2025.
        </p>
      </header>

      <div className="timeline-controls">
        <div className="timeline-legend" role="group" aria-label="Family filter">
          {LANE_ORDER.map((fam) => {
            const off = hidden.has(fam);
            return (
              <button
                key={fam}
                type="button"
                className={`timeline-legend__item ${off ? "is-off" : ""}`}
                onClick={() => toggle(fam)}
                aria-pressed={!off}
              >
                <span
                  className="timeline-legend__dot"
                  style={{ background: FAMILY_COLORS[fam] || DOT_COLOR_FALLBACK }}
                />
                {familyLabel(fam)}
              </button>
            );
          })}
        </div>
      </div>

      <div className="timeline-canvas fx-rise">
        {points.length === 0 ? (
          <div className="timeline-empty">No dated models in the dataset yet.</div>
        ) : (
          <div className="timeline-grid">
            <div className="timeline-axis" style={{ marginLeft: padLeft, marginRight: padRight }}>
              {yearTicks.map((t) => (
                <span
                  key={t.year}
                  className="timeline-axis__tick"
                  style={{ left: `${xPct(t.ts)}%` }}
                >
                  {t.year}
                </span>
              ))}
            </div>

            {LANE_ORDER.map((fam) => {
              const lanePoints = (lanes.get(fam) || []).filter((p) => !hidden.has(fam));
              return (
                <div
                  key={fam}
                  className="timeline-lane"
                  style={{ height: laneHeight }}
                >
                  <span className="timeline-lane__label">
                    {familyLabel(fam)}
                  </span>
                  <div className="timeline-lane__rail" style={{ left: padLeft, right: padRight }} />
                  {lanePoints.map((p) => {
                    const total = p.model.architecture_specs?.params_total;
                    // Dot radius: 5 to 14, log scale from 1B to 1T params
                    const r = total
                      ? Math.max(5, Math.min(16, 5 + Math.log10(total / 1e9) * 3))
                      : 5;
                    return (
                      <button
                        key={p.model.id}
                        type="button"
                        className="timeline-dot"
                        style={{
                          left: `calc(${padLeft}px + (100% - ${padLeft + padRight}px) * ${xPct(p.ts) / 100})`,
                          zIndex: 1,
                          width: r * 2,
                          height: r * 2,
                          borderColor: FAMILY_COLORS[fam] || DOT_COLOR_FALLBACK,
                          background: p.listed ? "var(--clay-surface-raised)" : FAMILY_COLORS[fam] || DOT_COLOR_FALLBACK
                        }}
                        aria-label={`${p.model.name}, ${dateLabel(p)}`}
                        onMouseEnter={(e) => showTooltip(e, p)}
                        onMouseLeave={() => setHover(null)}
                        onFocus={(e) => showTooltip(e, p)}
                        onBlur={() => setHover(null)}
                        onClick={() => navigate(`/model/${encodeURIComponent(p.model.id)}`)}
                      />
                    );
                  })}
                </div>
              );
            })}

            {hover && (
              <TimelineTooltip hover={hover} />
            )}
          </div>
        )}
      </div>

      <div className="timeline-months">
        {months.map(([month, entries], i) => (
          <details key={month} className="timeline-month clay" open={i < 2}>
            <summary>
              {new Date(`${month}-01`).toLocaleDateString(undefined, { month: "long", year: "numeric", timeZone: "UTC" })}
              <span>{entries.length} {entries.length === 1 ? "model" : "models"}</span>
            </summary>
            <ul>
              {entries.map((p) => (
                <li key={p.model.id}>
                  <Link to={`/model/${encodeURIComponent(p.model.id)}`}>
                    <span className="timeline-legend__dot" style={{ background: FAMILY_COLORS[p.model.family] || DOT_COLOR_FALLBACK }} />
                    <span>
                      <strong>{p.model.name}</strong>
                      <small>{p.model.companyName} · {dateLabel(p)}</small>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </details>
        ))}
      </div>
    </div>
  );
}

const dateLabel = (p) => `${p.listed ? "first listed" : "released"} ${fmtDate(p.date)}`;

function TimelineTooltip({ hover }) {
  const m = hover.point.model;
  const headline = pickHeadlineBenchmark(m.benchmarks || []);
  const headlineName = (m.benchmarks || []).find((b) => b.score === headline)?.benchmark_name || "—";
  return (
    <div
      className="timeline-tooltip"
      style={{ left: hover.x, top: hover.y, transform: `translate(-50%, ${hover.above ? "-100%" : "0"})` }}
      role="tooltip"
    >
      <div className="timeline-tooltip__name">{m.name}</div>
      <div className="timeline-tooltip__org">{m.companyName} · {dateLabel(hover.point)}</div>
      <div className="timeline-tooltip__row"><span>Family</span><strong>{familyLabel(m.family)}</strong></div>
      <div className="timeline-tooltip__row"><span>Total</span><strong>{fmtParams(m.architecture_specs?.params_total)}</strong></div>
      <div className="timeline-tooltip__row"><span>Active</span><strong>{fmtParams(m.architecture_specs?.params_active)}</strong></div>
      <div className="timeline-tooltip__row"><span>Context</span><strong>{fmtContext(m.architecture_specs?.context_window)}</strong></div>
      <div className="timeline-tooltip__row"><span>{headlineName}</span><strong>{headline != null ? fmtScore(headline, headlineName) : "—"}</strong></div>
    </div>
  );
}

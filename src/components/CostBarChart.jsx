import React, { useMemo, useState } from "react";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer
} from "recharts";
import { blendedCost, fmtPrice } from "../lib/format";
import { CB_PALETTE } from "../lib/palette";
import Bars3D, { ViewToggle } from "./Bars3D";
import "./CostBarChart.css";

const COLOR_INPUT = CB_PALETTE[4];    // blue
const COLOR_OUTPUT = CB_PALETTE[2];   // bluish green
const COLOR_BLENDED = CB_PALETTE[5];  // vermilion

const FLOOR = 0.01; // cheapest price on the log scale
const GROUPS = ["Input", "Output", "Blended"];

/**
 * Horizontal-grouped bar of input / output / blended cost per 1M tokens.
 * Log scale on Y so very cheap and very expensive models share the axis.
 *
 * Props:
 *   models: array of selected model objects
 */
export default function CostBarChart({ models }) {
  const [flat, setFlat] = useState(true);
  const data = useMemo(() => {
    return models.map((m) => {
      const p = m.pricing?.[0]?.delisted ? null : m.pricing?.[0];
      return {
        name: shortName(m),
        input: p?.input_price_per_m ?? null,
        output: p?.output_price_per_m ?? null,
        blended: blendedCost(m)
      };
    });
  }, [models]);

  const maxVal = Math.max(...data.flatMap((d) => [d.input, d.output, d.blended]).filter((v) => v > 0), 1);

  const series = useMemo(() => {
    const bar = (v) =>
      v == null ? null : { height: v === 0 ? null : Math.log(Math.max(v, FLOOR) / FLOOR) / Math.log(maxVal / FLOOR), text: fmtPrice(v) };
    return data.map((d, i) => ({
      id: models[i].id,
      name: d.name,
      bars: [bar(d.input), bar(d.output), bar(d.blended)]
    }));
  }, [data, models, maxVal]);

  const anyPricing = data.some((d) => d.input != null || d.output != null);

  if (!anyPricing) {
    return (
      <div className="costbar costbar--empty clay clay--md">
        <div className="costbar__emptyIcon" aria-hidden="true">$</div>
        <h3 className="costbar__emptyTitle">No pricing data</h3>
        <p className="costbar__emptyBody">
          None of the selected models have published pricing. We can't draw the cost axis without it.
        </p>
      </div>
    );
  }

  return (
    <div className="costbar clay clay--md">
      <header className="costbar__head">
        <h3>USD per 1M tokens</h3>
        <p className="costbar__sub">
          Log scale. Blended = 25% input + 75% output. Latency not yet measured.
        </p>
        <ViewToggle flat={flat} onChange={setFlat} />
      </header>

      {!flat && <Bars3D groups={GROUPS} series={series} label="Price per 1M tokens in 3D bars." />}
      {flat && <div className="costbar__chart">
        <ResponsiveContainer width="100%" height={Math.max(220, 50 + 50 * models.length)}>
          <BarChart
            data={data}
            layout="vertical"
            margin={{ top: 12, right: 24, bottom: 8, left: 12 }}
            barCategoryGap="22%"
          >
            <CartesianGrid stroke="rgba(140, 120, 180, 0.14)" strokeDasharray="3 3" horizontal={false} />
            <XAxis
              type="number"
              scale="log"
              domain={[0.01, Math.ceil(maxVal * 1.2)]}
              tickFormatter={(v) => fmtPrice(v)}
              tick={{ fill: "var(--clay-ink-soft)", fontSize: 11 }}
              stroke="rgba(140, 120, 180, 0.2)"
            />
            <YAxis
              type="category"
              dataKey="name"
              tick={{ fill: "var(--clay-ink)", fontSize: 12, fontWeight: 600 }}
              width={140}
              stroke="rgba(140, 120, 180, 0.2)"
            />
            <Tooltip content={<CostTooltip />} cursor={{ fill: "rgba(140, 120, 180, 0.08)" }} />
            <Legend iconType="square" iconSize={10} wrapperStyle={{ fontSize: 12, paddingTop: 6 }} />
            <Bar dataKey={plotted("input")}name="Input" fill={COLOR_INPUT} radius={[0, 6, 6, 0]} isAnimationActive={false} />
            <Bar dataKey={plotted("output")}name="Output" fill={COLOR_OUTPUT} radius={[0, 6, 6, 0]} isAnimationActive={false} />
            <Bar dataKey={plotted("blended")}name="Blended (25% input, 75% output)" fill={COLOR_BLENDED} radius={[0, 6, 6, 0]} isAnimationActive={false} />
          </BarChart>
        </ResponsiveContainer>
      </div>}

      <p className="costbar__note">
        Numbers come from OpenRouter's pricing mirror. Free models and models no longer listed have no bar.
      </p>
    </div>
  );
}

// A log axis cannot draw zero.
const plotted = (key) => (row) => (row[key] > 0 ? row[key] : null);

function shortName(m) {
  const name = m.name || m.id;
  return name.length > 24 ? `${name.slice(0, 22)}…` : name;
}

function CostTooltip({ active, payload }) {
  if (!active || !payload?.length) return null;
  const row = payload[0]?.payload;
  return (
    <div className="costbar__tooltip">
      <div className="costbar__tooltipTitle">{row?.name}</div>
      <div className="costbar__tooltipRow">
        <span className="costbar__tooltipDot" style={{ background: COLOR_INPUT }} />
        <span>Input</span>
        <span className="costbar__tooltipVal">{fmtPrice(row?.input)}</span>
      </div>
      <div className="costbar__tooltipRow">
        <span className="costbar__tooltipDot" style={{ background: COLOR_OUTPUT }} />
        <span>Output</span>
        <span className="costbar__tooltipVal">{fmtPrice(row?.output)}</span>
      </div>
      <div className="costbar__tooltipRow">
        <span className="costbar__tooltipDot" style={{ background: COLOR_BLENDED }} />
        <span>Blended (25% input, 75% output)</span>
        <span className="costbar__tooltipVal">{fmtPrice(row?.blended)}</span>
      </div>
    </div>
  );
}

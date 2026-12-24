import React, { useMemo } from "react";
import Scene3D from "./Scene3D";
import { seriesColors } from "../lib/palette";

const COLORS = seriesColors(4);
const PAD = { top: 28, right: 24, bottom: 64, left: 52 };
const START = { yaw: -0.3, pitch: 0.3 };

/**
 * Grouped 3D bars, one color per model.
 *
 * Props:
 *   groups: group names along the floor
 *   series: [{ id, name, bars: [{ height: 0..1, text } | null] }], null means no data
 */
export default function Bars3D({ groups, series, label }) {
  const { boxes, labels } = useMemo(() => {
    const pitch = series.length + 1;
    const wide = groups.length * 95;
    const boxes = [{ lo: [-0.5, -0.06, -0.4], hi: [groups.length * pitch - 0.5, 0, 1.2], color: "#d5d3de" }];
    const labels = groups.flatMap((text, g) => {
      const at = [g * pitch + series.length / 2, -0.06, -0.4];
      return [{ text, at, dy: 22, minWidth: wide }, { text, at, dy: 16, tilt: true, maxWidth: wide }];
    });
    series.forEach((s, i) =>
      s.bars.forEach((bar, g) => {
        const x = g * pitch + i;
        if (!bar) return;
        const top = Math.max(0.03, bar.height * groups.length * pitch * 0.4);
        boxes.push({ lo: [x + 0.1, 0, 0], hi: [x + 0.9, top, 0.8], color: COLORS[i], title: `${s.name}, ${groups[g]}: ${bar.text}` });
        labels.push({ text: bar.text, at: [x + 0.5, top, 0.4], dy: -10, minWidth: groups.length * pitch * 52 });
      })
    );
    return { boxes, labels };
  }, [groups, series]);

  return (
    <>
      <Scene3D boxes={boxes} labels={labels} height={360} pad={PAD} start={START} label={label} />
      <ul className="scene-legend">
        {series.map((s, i) => (
          <li key={s.id}><i style={{ background: COLORS[i] }} aria-hidden="true" />{s.name}</li>
        ))}
      </ul>
      <p className="scene-hint">Drag to rotate. Exact numbers are in the specs table below.</p>
    </>
  );
}

export function ViewToggle({ flat, onChange }) {
  return (
    <div className="view-toggle" role="group" aria-label="Chart view">
      {[["3D", false], ["Flat", true]].map(([text, value]) => (
        <button
          key={text}
          type="button"
          className={`filter-chip ${flat === value ? "is-active" : ""}`}
          aria-pressed={flat === value}
          onClick={() => onChange(value)}
        >
          {text}
        </button>
      ))}
    </div>
  );
}

import React, { useMemo } from "react";
import Scene3D from "./Scene3D";
import { seriesColors } from "../lib/palette";

const HEIGHT = 3;
const COLORS = seriesColors(4);
const PAD = { top: 34, right: 20, bottom: 16, left: 20 };
const START = { yaw: -0.45, pitch: 0.35 };

/** Layer stacks of the compared models on one scale: one slab per published layer. */
export default function LayerTowers({ models }) {
  const { towers, missing, boxes, labels } = useMemo(() => {
    const all = models.map((model, i) => ({ model, color: COLORS[i], layers: model.architecture_specs?.num_hidden_layers }));
    const towers = all.filter((t) => t.layers);
    const step = HEIGHT / Math.max(...towers.map((t) => t.layers));
    return {
      towers,
      missing: all.filter((t) => !t.layers).map((t) => t.model.name),
      boxes: towers.flatMap((t, i) =>
        Array.from({ length: t.layers }, (_, n) => ({
          lo: [i * 1.7, n * step, 0],
          hi: [i * 1.7 + 1, (n + 0.7) * step, 1],
          color: t.color
        }))
      ),
      labels: towers.map((t, i) => ({ text: String(t.layers), at: [i * 1.7 + 0.5, t.layers * step, 1], dy: -10 }))
    };
  }, [models]);

  return (
    <div className="towers clay">
      <Scene3D
        boxes={boxes}
        labels={labels}
        height={360}
        pad={PAD}
        start={START}
        label={`Layer counts in 3D. ${towers.map((t) => `${t.model.name}: ${t.layers}`).join(", ")}.`}
      />
      <ul className="scene-legend">
        {towers.map((t) => (
          <li key={t.model.id}><i style={{ background: t.color }} aria-hidden="true" />{t.model.name}: {t.layers} layers</li>
        ))}
      </ul>
      <p className="scene-hint">
        {missing.length > 0 && `Layer count not published: ${missing.join(", ")}. `}Drag to rotate.
      </p>
    </div>
  );
}

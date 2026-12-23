import React, { useState } from "react";
import { useDragRotate } from "../hooks/useDragRotate";
import { FAMILY_COLORS, FAMILY_COLORS_FALLBACK } from "../lib/palette";
import "./LayerTower.css";

const HEIGHT = 230;
const GAP = 70;

/** One slab per real transformer layer. The slider opens the stack at a layer. */
export default function LayerTower({ model }) {
  const a = model.architecture_specs || {};
  const layers = a.num_hidden_layers;
  const [open, setOpen] = useState(Math.ceil(layers / 2));
  const { angle, bind } = useDragRotate({ yaw: -0.7, pitch: 1.05, minPitch: 0.5, maxPitch: 1.5 });

  const step = HEIGHT / layers;
  const facts = [
    a.num_attention_heads && `${a.num_attention_heads} attention heads`,
    a.num_key_value_heads && `${a.num_key_value_heads} key/value heads`,
    a.hidden_size && `hidden size ${a.hidden_size.toLocaleString("en-US")}`,
    a.num_local_experts && `${a.num_local_experts} experts`
  ].filter(Boolean);

  return (
    <div className="tower clay" style={{ "--tower": FAMILY_COLORS[model.family] || FAMILY_COLORS_FALLBACK }}>
      <div
        className="tower__stage"
        tabIndex={0}
        role="img"
        aria-label={`3D stack of ${layers} transformer layers. Arrow keys rotate it.`}
        {...bind}
      >
        <div
          className="tower__body"
          style={{
            transform: `rotateX(${angle.pitch}rad) rotateZ(${angle.yaw}rad)`,
            // Each slab has two walls; keep them on the sides facing the viewer.
            "--front": Math.cos(angle.yaw) > 0 ? "100%" : "0%",
            "--side": Math.sin(angle.yaw) > 0 ? "100%" : "0%"
          }}
        >
          {Array.from({ length: layers }, (_, i) => {
            const lift = i + 1 > open ? GAP / 2 : -GAP / 2;
            return (
              <span
                key={i}
                className={i + 1 === open ? "is-open" : undefined}
                style={{ "--depth": `${Math.max(1, step * 0.7)}px`, transform: `translateZ(${(i - layers / 2) * step + lift}px)` }}
              />
            );
          })}
        </div>
      </div>
      <div className="tower__info">
        <p className="tower__count"><strong>{layers}</strong> layers, drawn one by one</p>
        {facts.length > 0 && <p>Each layer: {facts.join(", ")}.</p>}
        <label>
          Open at layer {open}
          <input type="range" min={1} max={layers} value={open} onChange={(e) => setOpen(Number(e.target.value))} />
        </label>
        <p className="tower__hint">Drag the stack to rotate it.</p>
      </div>
    </div>
  );
}

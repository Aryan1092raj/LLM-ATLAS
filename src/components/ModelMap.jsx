import React, { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useDragRotate } from "../hooks/useDragRotate";
import { fmtContext, fmtPrice } from "../lib/format";
import { FAMILY_COLORS, FAMILY_COLORS_FALLBACK } from "../lib/palette";

const INK = "#5a5675";
const scale = (values) => {
  const min = Math.min(...values);
  const span = Math.max(...values) - min || 1;
  return (v) => ((v - min) / span) * 2 - 1;
};

/** Rotatable 3D scatter on a canvas. x: price (log), y: Arena score, z: context window (log). */
export default function ModelMap({ rows, highlight }) {
  const navigate = useNavigate();
  const canvasRef = useRef(null);
  const drawn = useRef([]);
  const [width, setWidth] = useState(0);
  const [hover, setHover] = useState(null);
  const { angle, turn, bind, wasDragged } = useDragRotate({ yaw: -0.6, pitch: 0.35, minPitch: -0.1, maxPitch: 1.3 });
  const height = Math.round(Math.min(560, Math.max(340, width * 0.62)));

  const points = useMemo(() => {
    const x = scale(rows.map((r) => Math.log10(r.cost)));
    const y = scale(rows.map((r) => r.score));
    const z = scale(rows.map((r) => Math.log10(r.context)));
    return rows.map((r) => ({ row: r, at: [x(Math.log10(r.cost)), y(r.score), z(Math.log10(r.context))] }));
  }, [rows]);

  useEffect(() => {
    const parent = canvasRef.current.parentElement;
    const observer = new ResizeObserver(() => setWidth(parent.clientWidth));
    observer.observe(parent);
    return () => observer.disconnect();
  }, []);

  // One short turn on load shows that the chart is 3D.
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return undefined;
    let frame;
    const start = performance.now();
    let before = start;
    const step = (now) => {
      const left = 1 - (now - start) / 2500;
      if (left <= 0) return;
      turn(((now - before) / 1000) * 0.5 * left, 0);
      before = now;
      frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [turn]);

  useEffect(() => {
    if (!width) return;
    const canvas = canvasRef.current;
    const ratio = window.devicePixelRatio || 1;
    canvas.width = width * ratio;
    canvas.height = height * ratio;
    const ctx = canvas.getContext("2d");
    ctx.scale(ratio, ratio);

    const [cy, sy, cp, sp] = [Math.cos(angle.yaw), Math.sin(angle.yaw), Math.cos(angle.pitch), Math.sin(angle.pitch)];
    const turned = ([x, y, z]) => {
      const rx = x * cy + z * sy;
      const rz = z * cy - x * sy;
      const depth = rz * cp - y * sp;
      const zoom = 5 / (5 + depth);
      return { x: rx * zoom, y: -(y * cp + rz * sp) * zoom, depth, zoom };
    };
    // Fit the turned box to the canvas, so nothing is cut off at any angle.
    const corners = [-1, 1].flatMap((x) => [-1, 1].flatMap((y) => [-1, 1].map((z) => [x, y, z])));
    const box = corners.map(turned);
    const [left, right] = [Math.min(...box.map((p) => p.x)), Math.max(...box.map((p) => p.x))];
    const [top, bottom] = [Math.min(...box.map((p) => p.y)), Math.max(...box.map((p) => p.y))];
    const pad = 30;
    const fitX = (width - 2 * pad) / (right - left);
    const fitY = (height - 2 * pad) / (bottom - top);
    const sizeX = Math.min(fitX, fitY * 1.9);
    const sizeY = Math.min(fitY, fitX * 1.5);
    const project = (at) => {
      const p = turned(at);
      return {
        ...p,
        x: width / 2 + (p.x - (left + right) / 2) * sizeX,
        y: height / 2 + (p.y - (top + bottom) / 2) * sizeY
      };
    };
    const line = (a, b, style) => {
      const [p, q] = [project(a), project(b)];
      ctx.strokeStyle = style;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(q.x, q.y);
      ctx.stroke();
    };

    for (let i = -1; i <= 1; i += 0.5) {
      line([i, -1, -1], [i, -1, 1], "rgba(90, 86, 117, 0.22)");
      line([-1, -1, i], [1, -1, i], "rgba(90, 86, 117, 0.22)");
    }
    // The score axis stands on the leftmost corner, clear of the balls.
    const [ax, , az] = corners[box.findIndex((p) => p.x === left)];
    line([ax, -1, az], [ax, 1, az], "rgba(90, 86, 117, 0.6)");

    const visible = points.map((p) => ({ ...p, ...project(p.at) })).sort((a, b) => b.depth - a.depth);
    for (const p of visible) {
      const on = !highlight || p.row.model.companyKey === highlight;
      const color = FAMILY_COLORS[p.row.model.family] || FAMILY_COLORS_FALLBACK;
      p.r = (p.row === hover ? 10 : 6.5) * p.zoom;
      ctx.globalAlpha = on ? 0.35 : 0.05;
      line(p.at, [p.at[0], -1, p.at[2]], color);
      ctx.globalAlpha = on ? 1 : 0.12;
      const shade = ctx.createRadialGradient(p.x - p.r * 0.35, p.y - p.r * 0.35, p.r * 0.1, p.x, p.y, p.r);
      shade.addColorStop(0, "#fff");
      shade.addColorStop(0.45, color);
      shade.addColorStop(1, color);
      ctx.fillStyle = shade;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    ctx.fillStyle = INK;
    ctx.strokeStyle = "#fff";
    ctx.lineWidth = 4;
    ctx.lineJoin = "round";
    ctx.font = "600 13px Inter, system-ui, sans-serif";
    ctx.textAlign = "center";
    for (const [text, at] of [["Price →", [0, -1.15, -1.15]], ["Context →", [-1.2, -1.15, 0]], ["Arena score ↑", [ax, 1.12, az]]]) {
      const p = project(at);
      const half = ctx.measureText(text).width / 2 + 4;
      const spot = [Math.min(width - half, Math.max(half, p.x)), Math.min(height - 6, Math.max(14, p.y))];
      ctx.strokeText(text, ...spot);
      ctx.fillText(text, ...spot);
    }
    drawn.current = visible;
  }, [angle, points, width, height, highlight, hover]);

  // Nearest ball in front, among the highlighted ones.
  const pick = (e) => {
    const box = canvasRef.current.getBoundingClientRect();
    const [x, y] = [e.clientX - box.left, e.clientY - box.top];
    const hits = drawn.current.filter(
      (p) => (!highlight || p.row.model.companyKey === highlight) && Math.hypot(p.x - x, p.y - y) < p.r + 5
    );
    return hits.length ? hits[hits.length - 1].row : null;
  };

  return (
    <div className="model-map">
      <canvas
        ref={canvasRef}
        style={{ width: "100%", height, cursor: hover ? "pointer" : "grab" }}
        tabIndex={0}
        role="img"
        aria-label={`3D chart of ${rows.length} models by price, Arena score and context window. Arrow keys rotate it. The table below lists the same models.`}
        {...bind}
        onPointerMove={(e) => { bind.onPointerMove(e); setHover(pick(e)); }}
        onPointerLeave={() => setHover(null)}
        onClick={(e) => {
          const row = !wasDragged() && pick(e);
          if (row) navigate(`/model/${encodeURIComponent(row.model.id)}`);
        }}
      />
      <p className="model-map__hint" aria-hidden="true">
        {hover
          ? `${hover.model.name}: ${fmtPrice(hover.cost)}/M · Arena ${Math.round(hover.score)} · ${fmtContext(hover.context)} context`
          : "Drag to rotate. Click a ball to open the model."}
      </p>
    </div>
  );
}

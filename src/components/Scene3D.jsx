import React, { useMemo, useRef } from "react";
import { useDragRotate } from "../hooks/useDragRotate";
import { useWidth } from "../hooks/useWidth";
import { corners, drawOrder, makeView, visibleFaces } from "../lib/scene3d";
import "./Scene3D.css";

// Light comes from above: x walls plain, tops light, z walls dark.
const SHADE = [
  (c) => c,
  (c) => `color-mix(in srgb, ${c} 55%, white)`,
  (c) => `color-mix(in srgb, ${c} 82%, black)`
];
const CHAR = 7;
const LINE = 18;

/**
 * Boxes, labels and arrows that turn by dragging or with the arrow keys.
 *
 * Props:
 *   boxes: [{ lo, hi, color, title }]
 *   labels: [{ text, at }] centred on a point, or [{ text, side: box }] beside the scene, with a line to the box.
 *           `minWidth` and `maxWidth` limit it to some scene widths, `tilt` slants it.
 *   arrows: [{ points, color }] that run outside the boxes, on one side of the scene's centre
 *   pad: { top, right, bottom, left } pixels kept free for labels
 */
export default function Scene3D({ boxes, labels = [], arrows = [], label, height, pad, start }) {
  const ref = useRef(null);
  const width = useWidth(ref);
  const { angle, bind } = useDragRotate({ minPitch: 0.1, maxPitch: 1.3, ...start });

  const view = useMemo(() => makeView(angle), [angle]);
  const ordered = useMemo(() => drawOrder(boxes, view.depth), [boxes, view]);

  const flat = [...boxes.flatMap(corners), ...arrows.flatMap((a) => a.points)].map(view.turn);
  const [left, right] = [Math.min(...flat.map((p) => p.x)), Math.max(...flat.map((p) => p.x))];
  const [top, bottom] = [Math.min(...flat.map((p) => p.y)), Math.max(...flat.map((p) => p.y))];
  const roomX = Math.max(1, width - pad.left - pad.right);
  const roomY = height - pad.top - pad.bottom;
  const [fitX, fitY] = [roomX / (right - left), roomY / (bottom - top)];
  const [sizeX, sizeY] = [Math.min(fitX, fitY * 1.5), Math.min(fitY, fitX * 1.5)];
  const project = (at) => {
    const p = view.turn(at);
    return {
      x: pad.left + roomX / 2 + (p.x - (left + right) / 2) * sizeX,
      y: pad.top + roomY / 2 + (p.y - (top + bottom) / 2) * sizeY
    };
  };
  const path = (points) => points.map(project).map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ");

  // Side labels share one column right of the whole scene, so no box can sit under them.
  const columnX = pad.left + roomX / 2 + ((right - left) / 2) * sizeX + 22;
  const side = labels
    .filter((l) => l.side)
    .map((l) => {
      const pts = corners(l.side).map(project);
      const x = Math.max(...pts.map((p) => p.x));
      const ys = pts.filter((p) => p.x > x - 0.5).map((p) => p.y);
      const y = (Math.min(...ys) + Math.max(...ys)) / 2;
      return { text: l.text, x, y, labelY: y };
    })
    .sort((p, q) => p.y - q.y);
  side.forEach((l, i) => { if (i) l.labelY = Math.max(l.labelY, side[i - 1].labelY + LINE); });
  for (let i = side.length - 1, max = height - LINE / 2; i >= 0; i--, max -= LINE) {
    side[i].labelY = Math.min(side[i].labelY, max);
  }

  const place = (l) => {
    const p = project(l.at);
    const y = p.y + (l.dy || 0);
    if (l.tilt) return { x: p.x, y, anchor: "end", transform: `rotate(-35 ${p.x} ${y})` };
    const half = (l.text.length * CHAR) / 2;
    return { x: Math.min(width - half, Math.max(half, p.x)), y, anchor: "middle" };
  };

  const isBehind = ({ points }) =>
    points.reduce((sum, p) => sum + p.reduce((s, v, k) => s + v * view.depth[k] * (k === 1 ? 0 : 1), 0), 0) > 0;
  const arrow = (a, i) => {
    const [from, to] = a.points.slice(-2).map(project);
    const turn = (Math.atan2(to.y - from.y, to.x - from.x) * 180) / Math.PI;
    return (
      <g key={i}>
        <polyline points={path(a.points)} fill="none" stroke={a.color} strokeWidth="3" strokeLinejoin="round" />
        <path d="M2 0L-9 -6V6Z" fill={a.color} transform={`translate(${to.x} ${to.y}) rotate(${turn})`} />
      </g>
    );
  };

  return (
    <div className="scene3d" ref={ref} style={{ height }}>
      {width > 0 && (
        <svg width={width} height={height} tabIndex={0} role="img" aria-label={`${label} Arrow keys rotate it.`} {...bind}>
          {arrows.filter(isBehind).map(arrow)}
          {ordered.map((box) => (
            <g key={boxes.indexOf(box)}>
              {box.title && <title>{box.title}</title>}
              {visibleFaces(box, view.depth).map((f) => (
                <polygon key={f.axis} points={path(f.points)} style={{ fill: SHADE[f.axis](box.color) }} />
              ))}
            </g>
          ))}
          {arrows.filter((a) => !isBehind(a)).map(arrow)}
          {side.map((l) => (
            <g key={`${l.text} ${l.y}`}>
              <polyline className="scene3d__leader" points={`${l.x},${l.y} ${columnX - 5},${l.labelY}`} />
              <text x={columnX} y={l.labelY + 4}>{l.text}</text>
            </g>
          ))}
          {labels.filter((l) => !l.side && width >= (l.minWidth ?? 0) && width < (l.maxWidth ?? Infinity)).map((l, i) => {
            const { x, y, anchor, transform } = place(l);
            return <text key={i} x={x} y={y} textAnchor={anchor} transform={transform}>{l.text}</text>;
          })}
        </svg>
      )}
    </div>
  );
}

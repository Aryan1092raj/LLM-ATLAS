/**
 * Small 3D helpers for drawing axis-aligned boxes in SVG. y points up.
 * A box is { lo: [x, y, z], hi: [x, y, z] }.
 */
const AXES = [0, 1, 2];
const EPS = 1e-9;

/** Orthographic view. `depth` is how fast each axis moves away from the viewer. */
export function makeView({ yaw, pitch }) {
  const [cy, sy, cp, sp] = [Math.cos(yaw), Math.sin(yaw), Math.cos(pitch), Math.sin(pitch)];
  return {
    turn: ([x, y, z]) => ({ x: x * cy + z * sy, y: -(y * cp + (z * cy - x * sy) * sp) }),
    depth: [-sy * cp, -sp, cy * cp]
  };
}

export function corners({ lo, hi }) {
  return [lo[0], hi[0]].flatMap((x) => [lo[1], hi[1]].flatMap((y) => [lo[2], hi[2]].map((z) => [x, y, z])));
}

/** The three faces of a box that point at the viewer, as { axis, points }. */
export function visibleFaces({ lo, hi }, depth) {
  return AXES.map((axis) => {
    const [a, b] = AXES.filter((k) => k !== axis);
    const near = depth[axis] < 0 ? hi[axis] : lo[axis];
    const points = [[lo[a], lo[b]], [hi[a], lo[b]], [hi[a], hi[b]], [lo[a], hi[b]]].map(([u, v]) => {
      const p = [0, 0, 0];
      p[axis] = near;
      p[a] = u;
      p[b] = v;
      return p;
    });
    return { axis, points };
  });
}

/** Boxes from back to front. They must not overlap each other. */
export function drawOrder(boxes, depth) {
  const farSide = (a, b) =>
    AXES.some((k) => (depth[k] < 0 ? a.hi[k] <= b.lo[k] + EPS : a.lo[k] >= b.hi[k] - EPS));
  const seen = new Set();
  const out = [];
  const visit = (box) => {
    if (seen.has(box)) return;
    seen.add(box);
    for (const other of boxes) {
      if (!seen.has(other) && farSide(other, box) && !farSide(box, other)) visit(other);
    }
    out.push(box);
  };
  boxes.forEach(visit);
  return out;
}

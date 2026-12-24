import { useCallback, useRef, useState } from "react";

const clamp = (n, min, max) => Math.min(max, Math.max(min, n));
const KEYS = { ArrowLeft: [-0.12, 0], ArrowRight: [0.12, 0], ArrowUp: [0, 0.08], ArrowDown: [0, -0.08] };

/**
 * Turn a 3D view by dragging or with the arrow keys. Angles are in radians.
 * Set `touch-action: pan-y` on the element so vertical swipes still scroll the page.
 */
export function useDragRotate({ yaw, pitch, minPitch, maxPitch, maxYaw = Infinity }) {
  const [angle, setAngle] = useState({ yaw, pitch });
  const last = useRef(null);
  const moved = useRef(false);

  const turn = useCallback(
    (dYaw, dPitch) =>
      setAngle((a) => ({ yaw: clamp(a.yaw + dYaw, -maxYaw, maxYaw), pitch: clamp(a.pitch + dPitch, minPitch, maxPitch) })),
    [minPitch, maxPitch, maxYaw]
  );

  const end = () => { last.current = null; };
  const bind = {
    onPointerDown: (e) => {
      last.current = [e.clientX, e.clientY];
      moved.current = false;
      e.currentTarget.setPointerCapture(e.pointerId);
    },
    onPointerMove: (e) => {
      if (!last.current) return;
      const dx = e.clientX - last.current[0];
      const dy = e.clientY - last.current[1];
      if (!moved.current && Math.hypot(dx, dy) < 4) return;
      moved.current = true;
      last.current = [e.clientX, e.clientY];
      turn(dx * 0.008, dy * 0.006);
    },
    onPointerUp: end,
    onPointerCancel: end,
    onKeyDown: (e) => {
      if (!KEYS[e.key]) return;
      e.preventDefault();
      turn(...KEYS[e.key]);
    }
  };

  return { angle, turn, bind, wasDragged: () => moved.current };
}

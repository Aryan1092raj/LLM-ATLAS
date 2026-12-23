import { useEffect, useState } from "react";

const DURATION_MS = 900;

// Counts from 0 to `value`. Shows the final number at once for reduced motion.
export default function CountUp({ value }) {
  const [progress, setProgress] = useState(() =>
    window.matchMedia?.("(prefers-reduced-motion: no-preference)").matches ? 0 : 1
  );

  useEffect(() => {
    if (progress === 1) return undefined;
    let frame;
    let start;
    const tick = (time) => {
      start ??= time;
      const t = Math.min((time - start) / DURATION_MS, 1);
      setProgress(1 - (1 - t) ** 3);
      if (t < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
    // Runs once per mount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return <>{Math.round(value * progress)}</>;
}

import React, { Suspense, useEffect, useRef, useState } from "react";

/** Mounts its children, and so downloads any lazy component in them, just before they scroll into view. */
export default function WhenVisible({ height, children }) {
  const [visible, setVisible] = useState(() => !("IntersectionObserver" in window));
  const ref = useRef(null);

  useEffect(() => {
    if (visible) return;
    const observer = new IntersectionObserver(
      (entries) => { if (entries.some((e) => e.isIntersecting)) setVisible(true); },
      { rootMargin: "400px 0px" }
    );
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, [visible]);

  const placeholder = <div ref={ref} className="fx-shimmer" style={{ height, borderRadius: "var(--r-md)" }} aria-hidden="true" />;
  return visible ? <Suspense fallback={placeholder}>{children}</Suspense> : placeholder;
}

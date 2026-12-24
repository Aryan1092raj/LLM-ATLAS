import React from "react";
import { Link } from "react-router-dom";

export default function NotFoundPage() {
  return (
    <div className="section fx-fade">
      <div className="clay clay--lg fx-pop" style={{ padding: 48, textAlign: "center", maxWidth: 540, margin: "60px auto" }}>
        <h2>Page not found</h2>
        <p style={{ color: "var(--clay-ink-soft)", marginTop: 12, lineHeight: 1.6, fontSize: "1.05rem" }}>
          Nothing lives at this address. The link may be old or mistyped.
        </p>
        <div style={{ marginTop: 28, display: "flex", gap: 12, justifyContent: "center", flexWrap: "wrap" }}>
          <Link to="/" className="btn btn--accent">Return to Atlas</Link>
          <Link to="/compare" className="btn btn--ghost">Compare Models</Link>
        </div>
      </div>
    </div>
  );
}
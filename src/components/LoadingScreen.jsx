import React from "react";
import "./LoadingScreen.css";

// The server sends each page's content inside #root. Read it before React clears it,
// so the reader keeps it on screen while the data loads.
const served = document.getElementById("root")?.innerHTML.trim();

export default function LoadingScreen() {
  if (served) return <div dangerouslySetInnerHTML={{ __html: served }} />;
  return (
    <div className="loading-screen" role="status" aria-live="polite">
      <div className="loading-clay">
        <div className="loading-orb" />
        <p>Loading model atlas…</p>
      </div>
    </div>
  );
}
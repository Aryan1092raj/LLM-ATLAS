import React from "react";

const COMPANY_LOGOS = {
  openai: "gpt.png",
  anthropic: "claude-128.webp",
  google: "google-128.webp",
  "google-open": "google-128.webp",
  meta: "meta-128.webp",
  deepseek: "deepseek.png",
  qwen: "qwen1.png",
  falcon: "falcon.jpeg"
};
// Wide files with the mark in the middle: crop them to a square.
const CROPPED = new Set(["deepseek.png"]);

/** Company logo, or the company's initial when there is no logo file. */
export default function ModelIcon({ model, size = 48 }) {
  const file = COMPANY_LOGOS[model?.companyKey || model?.key];
  const box = { width: size, height: size, borderRadius: Math.round(size / 5), flexShrink: 0 };

  if (!file) {
    const name = model?.companyName || model?.name || "?";
    const hue = [...name].reduce((sum, c) => sum + c.charCodeAt(0) * 7, 0) % 360;
    return (
      <span
        aria-hidden="true"
        style={{
          ...box,
          display: "inline-grid",
          placeItems: "center",
          background: `hsl(${hue} 45% 90%)`,
          color: `hsl(${hue} 55% 28%)`,
          fontSize: size * 0.45,
          fontWeight: 700
        }}
      >
        {name[0].toUpperCase()}
      </span>
    );
  }
  return (
    <img
      src={`${process.env.PUBLIC_URL}/images/${file}`}
      alt=""
      loading="lazy"
      width={size}
      height={size}
      style={{ ...box, objectFit: CROPPED.has(file) ? "cover" : "contain", background: "#fff", border: "1px solid var(--clay-line)" }}
    />
  );
}

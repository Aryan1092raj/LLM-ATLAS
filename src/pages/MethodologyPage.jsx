import React from "react";
import { Link } from "react-router-dom";
import { useRevealLive } from "../hooks/useReveal";
import { METHODOLOGY_CONTENT } from "../data/methodologyContent";
import "./MethodologyPage.css";

export default function MethodologyPage() {
  useRevealLive();
  return <div className="section fx-fade">
    <header className="fx-rise" style={{ marginBottom: 32 }}><h1>Methodology</h1><p style={{ color: "var(--clay-ink-soft)", marginTop: 6 }}>Every number links to its source. Here is how we collect and interpret the data, and where information is missing.</p></header>
    <div className="methodology-sections">{METHODOLOGY_CONTENT.map(({ title, paragraphs }) => <Section key={title} title={title}>
      {paragraphs.map((text, i) => <p key={i}>{text}</p>)}
      {title === "Headline score" && <p><a href="https://huggingface.co/datasets/lmarena-ai/leaderboard-dataset" target="_blank" rel="noreferrer">Arena scores: LMArena leaderboard dataset, CC BY 4.0</a></p>}
      {title === "Architecture and sources" && <p><Link to="/families" style={{ color: "var(--clay-accent)" }}>Architecture families</Link></p>}
    </Section>)}</div>
  </div>;
}

function Section({ title, children }) {
  return <section className="clay fx-reveal" style={{ padding: 28, marginBottom: 20 }}><h2 style={{ marginTop: 0, marginBottom: 12, fontSize: "1.2rem" }}>{title}</h2><div style={{ color: "var(--clay-ink-soft)", lineHeight: 1.65 }}>{children}</div></section>;
}

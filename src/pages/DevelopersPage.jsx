import React from "react";
import ArenaCredit from "../components/ArenaCredit";
import { API_BASE, API_ENDPOINTS, API_NOTES, API_SAMPLES } from "../data/apiContent";
import "./DevelopersPage.css";

export default function DevelopersPage() {
  return <div className="section api-page">
    <header>
      <h1>Free API</h1>
      <div className="api-notes">{API_NOTES.map((text) => <p key={text}>{text}</p>)}</div>
    </header>

    <div className="api-grid">
      <section className="clay api-card">
        <h2>Quick start</h2>
        <p>Get the five highest rated models.</p>
        {API_SAMPLES.map(([label, code]) => <div key={label}>
          <h3>{label}</h3>
          <pre tabIndex={0} aria-label={`${label} example`}><code>{code}</code></pre>
        </div>)}
      </section>

      {API_ENDPOINTS.map(({ path, title, text, params, example }) => <section key={path} className="clay api-card">
        <h2>{title}</h2>
        <p>{text}</p>
        <pre tabIndex={0} aria-label={`${title} address`}><code>GET {API_BASE}{path}</code></pre>
        {params.length > 0 && <dl>
          {params.map(([name, meaning]) => <div key={name}><dt><code>{name}</code></dt><dd>{meaning}</dd></div>)}
        </dl>}
        <a className="btn" href={example} target="_blank" rel="noreferrer" aria-label={`Open an example for ${title}`}>Open an example</a>
      </section>)}

      <section className="clay api-card">
        <h2>More</h2>
        <p>The <a href="/openapi.json">OpenAPI file</a> describes every field. Import it into Postman or a code generator. AI agents can start from <a href="/llms.txt">llms.txt</a>.</p>
        <p>If you show Arena scores, credit the source. <ArenaCredit /></p>
      </section>
    </div>
  </div>;
}

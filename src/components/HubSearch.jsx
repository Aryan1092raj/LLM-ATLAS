import React, { useEffect, useRef, useState } from "react";

const LIMIT = 50;
const ID_PATTERN = /^[\w.-]+(\/[\w.-]+)?$/;

/** Searches every public model on Hugging Face. Runs on request only, because the search text leaves this site. */
export default function HubSearch({ query, knownIds }) {
  const [result, setResult] = useState({ status: "idle" });
  const controller = useRef(null);

  useEffect(() => {
    setResult({ status: "idle" });
    return () => controller.current?.abort();
  }, [query]);

  const search = async () => {
    controller.current?.abort();
    const current = new AbortController();
    controller.current = current;
    setResult({ status: "loading" });
    try {
      const params = new URLSearchParams({ search: query, limit: LIMIT, sort: "downloads", direction: -1 });
      const response = await fetch(`https://huggingface.co/api/models?${params}`, { signal: current.signal });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const found = await response.json();
      if (current.signal.aborted) return;
      setResult({
        status: "ready",
        full: found.length === LIMIT,
        models: found.filter((m) => ID_PATTERN.test(m.id) && !knownIds.has(m.id.toLowerCase()))
      });
    } catch {
      if (!current.signal.aborted) setResult({ status: "error" });
    }
  };

  return (
    <section className="hub-search" aria-label="Hugging Face search">
      <button type="button" className="btn" disabled={result.status === "loading"} onClick={search}>
        Search all of Hugging Face for “{query}”
      </button>
      <div aria-live="polite">
        {result.status === "loading" && <p className="calc__note">Searching Hugging Face…</p>}
        {result.status === "error" && <p className="calc__note">Hugging Face did not answer. Try again in a minute.</p>}
        {result.status === "ready" && (
          <p className="calc__note">
            {result.models.length
              ? `${result.models.length} more on Hugging Face${result.full ? `, from the ${LIMIT} most downloaded matches` : ""}.`
              : "Nothing more found on Hugging Face."}
          </p>
        )}
      </div>
      {result.models?.length > 0 && (
        <ul className="hub-search__list clay">
          {result.models.map((m) => (
            <li key={m.id}>
              <a className="calc__model" href={`https://huggingface.co/${m.id}`} target="_blank" rel="noreferrer">
                {m.id} <span aria-hidden="true">↗</span>
              </a>
              <small>{[m.pipeline_tag, `${(m.downloads || 0).toLocaleString()} downloads`].filter(Boolean).join(" · ")}</small>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

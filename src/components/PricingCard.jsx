import React from "react";
import { fmtDate, fmtParams, fmtPrice } from "../lib/format";

const SOURCE_URLS = {
  openrouter: "https://openrouter.ai/models",
  DeepInfra: "https://deepinfra.com/pricing",
  "Together AI": "https://www.together.ai/pricing"
};

export function estimatePriceForTenDollars(price) {
  if (price == null || price <= 0) return null;
  const tokens = Math.round(10_000_000 / price);
  return { tokens, words: Math.round(tokens * 0.75) };
}

function providerLabel(provider) {
  return provider === "openrouter" ? "OpenRouter" : provider || "—";
}

export default function PricingCard({ pricing }) {
  if (!pricing || pricing.length === 0) {
    return (
      <div className="bench-empty fx-fade">
        <strong>Pricing not listed.</strong>
        <p style={{ marginTop: 8, color: "var(--clay-ink-faint)", fontSize: "0.9rem" }}>
          No hosted provider currently routes this model through public APIs at our data sources.
        </p>
      </div>
    );
  }
  return (
    <div className="fx-stagger" style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      {pricing.map((p, i) => (
        <div key={i} className="pricing-card">
          <Price label="Input" price={p.input_price_per_m} />
          <Price label="Output" price={p.output_price_per_m} />
          <Price label="Cache read" price={p.cache_read_price_per_m} />
          <Price label="Cache write" price={p.cache_write_price_per_m} />
          <div className="pricing-card__col">
            <div className="pricing-card__label">{p.delisted ? "No longer listed, last price" : "Price source"}</div>
            <div className="pricing-card__value pricing-card__value--text">
              {SOURCE_URLS[p.provider]
                ? <a href={SOURCE_URLS[p.provider]} target="_blank" rel="noopener noreferrer">{providerLabel(p.provider)}</a>
                : providerLabel(p.provider)}
            </div>
            <div className="pricing-card__checked">
              {p.fetched_at ? `checked ${fmtDate(p.fetched_at)}` : "check date unknown"}
            </div>
          </div>
          {!p.delisted && <PriceEstimate input={p.input_price_per_m} output={p.output_price_per_m} />}
        </div>
      ))}
    </div>
  );
}

function PriceEstimate({ input, output }) {
  const inputEstimate = estimatePriceForTenDollars(input);
  const outputEstimate = estimatePriceForTenDollars(output);
  if (!inputEstimate && !outputEstimate) return null;
  const parts = [[inputEstimate, "input"], [outputEstimate, "output"]]
    .filter(([estimate]) => estimate)
    .map(([{ tokens, words }, kind]) => `${fmtParams(tokens)} ${kind} tokens (${fmtParams(words)} words)`);
  return (
    <div className="pricing-card__estimate">
      $10 buys about {parts.join(" or ")}. Estimate at 0.75 English words per token.
    </div>
  );
}

function Price({ label, price }) {
  return (
    <div className="pricing-card__col">
      <div className="pricing-card__label">{label}</div>
      {price == null
        ? <div className="pricing-card__value pricing-card__value--text">Not published</div>
        : <div className="pricing-card__value">{fmtPrice(price)}<span className="pricing-card__unit">/M tok</span></div>}
    </div>
  );
}

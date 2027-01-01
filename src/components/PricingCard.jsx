import React from "react";
import { fmtPrice, priceSource } from "../lib/format";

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
            <div className="pricing-card__value pricing-card__value--text">{priceSource(p)}</div>
          </div>
        </div>
      ))}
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

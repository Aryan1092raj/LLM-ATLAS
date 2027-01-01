import React, { useContext } from "react";
import { useParams, Link } from "react-router-dom";
import { DataContext } from "../context/DataContext";
import { useRevealLive } from "../hooks/useReveal";
import ModelBrowser from "../components/ModelBrowser";
import ModelCard from "../components/ModelCard";
import ModelIcon from "../components/ModelIcon";

export default function CompanyPage() {
  const { companyKey } = useParams();
  const { companies } = useContext(DataContext);
  useRevealLive([companyKey]);

  const company = companies.find((c) => c.key === companyKey);
  if (!company) {
    return (
      <div className="section fx-fade">
        <div className="clay clay--lg fx-pop" style={{ padding: 48, textAlign: "center", maxWidth: 540, margin: "60px auto" }}>
          <h2>Company not found</h2>
          <p style={{ color: "var(--clay-ink-soft)", marginTop: 12, lineHeight: 1.6, fontSize: "1.05rem" }}>
            We don't track a company at this address. The link may be old.
          </p>
          <Link to="/" className="btn btn--accent" style={{ marginTop: 24 }}>← Return to Atlas</Link>
        </div>
      </div>
    );
  }

  return (
    <div className="section fx-fade">
      <nav aria-label="breadcrumb" style={{ marginBottom: 16, fontSize: "0.85rem", color: "var(--clay-ink-faint)" }}>
        <Link to="/" style={{ color: "var(--clay-accent)" }}>Home</Link> <span>›</span> {company.name}
      </nav>

      <header className="fx-rise" style={{ marginBottom: 24, display: "flex", alignItems: "center", gap: 16 }}>
        <ModelIcon model={company} size={60} />
        <div>
          <h1 style={{ margin: 0 }}>{company.name}</h1>
          <p style={{ color: "var(--clay-ink-soft)", marginTop: 4 }}>
            {company.models.length} model{company.models.length === 1 ? "" : "s"} tracked.{" "}
            <a className="text-link" href={`/feed.xml?company=${encodeURIComponent(company.key)}`}>RSS alerts for new models and prices</a>
          </p>
        </div>
      </header>

      <ModelBrowser
        models={company.models.map((m) => ({ ...m, companyName: company.name, companyKey: company.key }))}
        renderItem={(m) => <ModelCard model={m} />}
      />
    </div>
  );
}
import React, { useContext, useMemo } from "react";
import { useParams, Link } from "react-router-dom";
import { DataContext } from "../context/DataContext";
import { useRevealLive } from "../hooks/useReveal";
import LayerTower from "../components/LayerTower";
import ArchitecturePanel from "../components/ArchitecturePanel";
import BenchmarksTable from "../components/BenchmarksTable";
import Measurements from "../components/Measurements";
import PricingCard from "../components/PricingCard";
import { StatusChip, FamilyChip, DisclosureChip } from "../components/ModelCard";
import ModelIcon from "../components/ModelIcon";
import { BLEND_LABEL, pickHeadlineBenchmark, blendedCost } from "../lib/format";
import { huggingFaceFilesUrl } from "../lib/huggingFace";
import getDiagramComponent, { hasOwnDiagram } from "../architectures/DiagramRegistry";
import "./ModelDetailPage.css";

export default function ModelDetailPage() {
  const { "*": modelId } = useParams();
  const { findModel } = useContext(DataContext);
  useRevealLive([modelId]);

  const model = useMemo(() => {
    const decoded = decodeURIComponent(modelId || "");
    return findModel(decoded);
  }, [findModel, modelId]);

  if (!model) {
    return (
      <div className="section fx-fade">
        <div className="clay clay--lg fx-pop" style={{ padding: 48, textAlign: "center", maxWidth: 540, margin: "60px auto" }}>
          <h2>Model not found</h2>
          <p style={{ color: "var(--clay-ink-soft)", marginTop: 12, lineHeight: 1.6, fontSize: "1.05rem" }}>
            We don't track a model at this address. The link may be old.
          </p>
          <Link to="/" className="btn btn--accent" style={{ marginTop: 24 }}>← Return to Atlas</Link>
        </div>
      </div>
    );
  }

  const quality = pickHeadlineBenchmark(model.benchmarks || []);
  const cost = blendedCost(model);

  return (
    <div className="section fx-fade model-detail">
      <nav aria-label="breadcrumb" className="crumbs">
        <Link to="/" className="crumbs__link">Home</Link>
        <span className="crumbs__sep">›</span>
        <Link to={`/company/${model.companyKey}`} className="crumbs__link">{model.companyName}</Link>
        <span className="crumbs__sep">›</span>
        <span className="crumbs__current">{model.name}</span>
      </nav>

      <header className="model-detail__header fx-rise">
        <ModelIcon model={model} size={64} />
        <div>
          <div className="model-detail__chips">
            <StatusChip status={model.status} />
            <FamilyChip family={model.family} />
            <DisclosureChip d={model.architecture_specs?.disclosure} />
          </div>
          <h1 style={{ marginTop: 6, marginBottom: 0 }}>{model.name}</h1>
          <p style={{ color: "var(--clay-ink-soft)", marginTop: 4 }}>{model.companyName}</p>
        </div>
      </header>

      {model.why && !model.why.startsWith("Auto-added") && (
        <div className="model-detail__why clay fx-rise">
          <p>{model.why}</p>
        </div>
      )}

      <div className="model-detail__layout">
        <div className="model-detail__main">
          <div className="fx-reveal">
            <ArchitecturePanel model={model} />
          </div>

          <section className="fx-reveal">
            <header style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: 12 }}>
              <h2>Benchmarks</h2>
              <span style={{ fontSize: "0.8rem", color: "var(--clay-ink-faint)" }}>
                Raw scores · no composites
              </span>
            </header>
            <BenchmarksTable benchmarks={model.benchmarks || []} />
          </section>

          <section className="fx-reveal">
            <header style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: 12 }}>
              <h2>Hosted pricing</h2>
              <span style={{ fontSize: "0.8rem", color: "var(--clay-ink-faint)" }}>
                USD per 1M tokens
              </span>
            </header>
            <PricingCard pricing={model.pricing || []} />
          </section>

          <Measurements model={model} />
        </div>

        <aside className="model-detail__sidebar fx-reveal">
          <section className="clay clay--sm" style={{ padding: 20 }}>
            <h3>Derived metrics</h3>
            <Metric label="Headline score" value={quality != null ? Math.round(quality) : "—"} hint="Arena ELO if available, else best" />
            <Metric label="Blended cost" value={cost != null ? `$${cost.toFixed(3)}/M` : "—"} hint={BLEND_LABEL} />
          </section>

          {model.hugging_face_repo && (
            <section className="clay clay--sm" style={{ padding: 20, marginTop: 16 }}>
              <h3>Download</h3>
              <p><a className="text-link" href={huggingFaceFilesUrl(model.hugging_face_repo)} target="_blank" rel="noreferrer">Model files on Hugging Face</a></p>
              <code style={{ overflowWrap: "anywhere" }}>hf download {model.hugging_face_repo}</code>
            </section>
          )}

          {model.features && Object.keys(model.features).length > 0 && (
            <section className="clay clay--sm" style={{ padding: 20, marginTop: 16 }}>
              <h3>Quick facts</h3>
              <dl className="facts">
                {Object.entries(model.features).slice(0, 8).map(([k, v]) => (
                  <div key={k} className="facts__row">
                    <dt>{k}</dt>
                    <dd>{v}</dd>
                  </div>
                ))}
              </dl>
            </section>
          )}
        </aside>
      </div>

      {model.architecture_specs?.num_hidden_layers && (
        <section className="fx-reveal">
          <h2 style={{ marginBottom: 12 }}>Layers in 3D</h2>
          <LayerTower key={model.id} model={model} />
        </section>
      )}

      {hasOwnDiagram(model) && (
        <section className="fx-reveal">
          <h2 style={{ marginBottom: 12 }}>Architecture diagram</h2>
          <DiagramSlot model={model} />
        </section>
      )}

      {/* Compare CTA */}
      <div className="model-detail__cta fx-pop">
        <div>
          <h3>Put this model side-by-side.</h3>
          <p style={{ color: "var(--clay-ink-soft)", marginTop: 4 }}>
            Compare up to 4 models on architecture, benchmarks and pricing.
          </p>
        </div>
        <Link to={`/compare?ids=${encodeURIComponent(model.id)}`} className="btn btn--accent">
          Open in compare →
        </Link>
      </div>
    </div>
  );
}

function Metric({ label, value, hint }) {
  return (
    <div className="metric">
      <div className="metric__label">{label}</div>
      <div className="metric__value">{value}</div>
      {hint && <div className="metric__hint">{hint}</div>}
    </div>
  );
}

/**
 * DiagramSlot — loads the interactive architecture diagram component
 * from DiagramRegistry for open-weight models. For closed undisclosed models,
 * displays an honest "Architecture undisclosed" notice without contradictory diagrams.
 */
function DiagramSlot({ model }) {
  const [Comp, setComp] = React.useState(null);
  const [tried, setTried] = React.useState(false);

  React.useEffect(() => {
    let cancelled = false;
    getDiagramComponent(model).then((C) => {
      if (cancelled) return;
      if (C) setComp(() => C);
      setTried(true);
    });
    return () => { cancelled = true; };
  }, [model]);

  if (!tried) {
    return <div className="diagram-slot fx-shimmer" style={{ height: 280, borderRadius: 22 }} aria-hidden="true" />;
  }

  if (!Comp) {
    return (
      <div className="clay clay--inset" style={{ padding: 28, textAlign: "center", color: "var(--clay-ink-soft)" }}>
        <p>Interactive architecture diagram for this model is pending mapping.</p>
      </div>
    );
  }

  return (
    <div className="clay" style={{ padding: 16, overflow: "hidden" }}>
      <Comp />
    </div>
  );
}
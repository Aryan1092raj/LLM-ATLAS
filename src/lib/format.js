/**
 * Pure utilities — no React deps. Kept in /lib per ARCHITECTURE.md §5.
 */

export function fmtParams(n) {
  if (n == null) return "—";
  if (n >= 1e9) return `${(n / 1e9).toFixed(n >= 1e10 ? 0 : 1)}B`;
  if (n >= 1e6) return `${(n / 1e6).toFixed(1)}M`;
  if (n >= 1e3) return `${(n / 1e3).toFixed(1)}K`;
  return String(n);
}

export function fmtPrice(n) {
  if (n == null) return "—";
  if (n === 0) return "Free";
  if (n < 1) return `$${n.toFixed(3)}`;
  return `$${n.toFixed(2)}`;
}

export function fmtContext(n) {
  if (n == null) return "—";
  if (n >= 1e6) return `${(n / 1e6).toFixed(1)}M`;
  if (n >= 1e3) return `${(n / 1e3).toFixed(0)}K`;
  return String(n);
}

export function fmtDate(s) {
  if (!s) return "";
  const d = new Date(s);
  // Dates without a time are UTC; local time would show the day before in the Americas.
  return d.toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric", timeZone: "UTC" });
}

/** A bill, not a unit price: zero is an amount, and small costs keep four decimals. */
export function fmtCost(n) {
  if (n == null) return "—";
  if (n > 0 && n < 0.0001) return "<$0.0001";
  return `$${n.toFixed(n > 0 && n < 0.01 ? 4 : 2)}`;
}

/** Indian digit grouping (₹1,50,000), in whole rupees from ₹1,000 up. */
export function fmtRupees(n) {
  if (n == null) return "—";
  if (n > 0 && n < 0.001) return "<₹0.001";
  const digits = n >= 1000 ? 0 : n > 0 && n < 1 ? 3 : 2;
  return `₹${n.toLocaleString("en-IN", { minimumFractionDigits: digits, maximumFractionDigits: digits })}`;
}

/** India's goods and services tax on imported software services. */
export const INDIA_GST = 0.18;

/** "OpenRouter, checked Jan 1, 2027" for a pricing row. */
export function priceSource(price) {
  if (!price) return "—";
  const name = price.provider === "openrouter" ? "OpenRouter" : price.provider;
  return price.fetched_at ? `${name}, checked ${fmtDate(price.fetched_at)}` : name;
}

/** The source most of these prices share, so a table can state it once. Null without prices. */
export function commonPriceSource(prices) {
  const counts = new Map();
  for (const price of prices) {
    const source = priceSource(price);
    counts.set(source, (counts.get(source) || 0) + 1);
  }
  return [...counts].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
}

export const BLEND_LABEL = "25% input, 75% output";

/**
 * Pick a headline benchmark for value-frontier comparisons:
 *   prefer Arena-ELO (broad), else max non-Arena score normalized to 0-100.
 */
export function pickHeadlineBenchmark(benchmarks) {
  if (!benchmarks?.length) return null;

  // Arena-ELO is the preferred headline benchmark.
  // Vision, Webdev and other boards use their own scales.
  const arena = benchmarks.find((b) =>
    /^arena[-_ ]?elo$/i.test(b.benchmark_name)
  );

  if (arena) return arena.score;
  // Scores from different benchmark families may use
  // different scales and cannot safely be compared.
  // Do not guess a scale based on the numerical value.
  return null;
}

/**
 * Value-frontier helper: blended cost ($/M tokens, 1:3 input:output weight)
 */
export function blendedCost(model) {
  const p = model?.pricing?.[0];
  if (!p || p.delisted || p.input_price_per_m == null || p.output_price_per_m == null) return null;
  return (p.input_price_per_m * 0.25) + (p.output_price_per_m * 0.75);
}

export function valueFrontier(models) {
  // Pareto-optimal over (cost, -quality). Returns Set of model ids on the frontier.
  const pts = models
    .map((m) => ({ id: m.id, cost: blendedCost(m), quality: pickHeadlineBenchmark(m.benchmarks || []) }))
    .filter((p) => p.cost != null && p.quality != null);

  const frontier = new Set();
  for (const p of pts) {
    let dominated = false;
    for (const q of pts) {
      if (q === p) continue;
      if (q.cost <= p.cost && q.quality >= p.quality && (q.cost < p.cost || q.quality > p.quality)) {
        dominated = true;
        break;
      }
    }
    if (!dominated) frontier.add(p.id);
  }
  return frontier;
}

export function familyLabel(f) {
  return {
    dense: "Dense",
    moe: "MoE",
    hybrid_attention_ssm: "Hybrid (SSM+Attn)",
    looped: "Looped",
    multimodal: "Multimodal",
    unknown: "Architecture unconfirmed"
  }[f] || f;
}

export function disclosureLabel(d) {
  return {
    open_weight: "Open weights",
    closed_undisclosed: "Architecture undisclosed",
    partial: "Partial disclosure"
  }[d] || d;
}

/**
 * Format a raw benchmark score for display. ELO/normalised scales detect by range.
 */
export function fmtScore(score, name = "") {
  if (score == null || Number.isNaN(score)) return "—";
  if (/arena[-_ ]?elo/i.test(name)) return String(Math.round(score));
  // The agent board has its own scale around zero, so it is shown as published.
  if (/^arena-agent$/i.test(name)) return String(+score.toFixed(3));
  if (score <= 1) return (score * 100).toFixed(2);
  if (score < 10) return score.toFixed(2);
  return score.toFixed(1);
}

// These boards have scales of their own, and "Arena-ELO-Math" is not the MATH test.
const NOT_ON_RADAR = /^arena-(agent|elo-(coding|math|creative-writing|instruction-following))$/i;

/** Names of the benchmarks the radar chart draws for these models. */
export function radarBenchmarks(models) {
  const names = models.flatMap((m) => (m.benchmarks || []).map((b) => b.benchmark_name));
  return [...new Set(names)].filter((name) => !NOT_ON_RADAR.test(name)).sort();
}

/** The published interval of a benchmark row, or null when there is none. */
export function fmtInterval(row) {
  if (row?.score_lower == null || row.score_upper == null) return null;
  return `${fmtScore(row.score_lower, row.benchmark_name)} to ${fmtScore(row.score_upper, row.benchmark_name)}`;
}
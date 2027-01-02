import { blendedCost, fmtContext, fmtPrice, pickHeadlineBenchmark } from "./format";

const PAIR_POOL = 12;
const PER_COMPANY = 2;
const TIE_SCORE = 10;

const baseSlug = (value) => String(value).split("/").pop().toLowerCase();
const slugs = (m) => [m.id, ...(m.aliases || [])].map(baseSlug);
const modelSlug = (m, models) => {
  const base = baseSlug(m.id);
  const clashes = models?.filter((other) => slugs(other).includes(base)) || [];
  return clashes.length > 1 && clashes[0] !== m ? m.id.toLowerCase().replace(/\//g, "--") : base;
};
const context = (m) => m.architecture_specs?.context_window || 0;

/** Current price, Arena score and context window are all known. */
const isComparable = (m) => blendedCost(m) != null && pickHeadlineBenchmark(m.benchmarks) != null && context(m) > 0;

export function pairPath(a, b, models) {
  return `/compare/${[modelSlug(a, models), modelSlug(b, models)].sort().map(encodeURIComponent).join("-vs-")}`;
}

/** Finds the two models of "gpt-5-vs-gemini-3", or null when either is unknown or lacks data. */
export function findPair(text, models) {
  const parts = text.toLowerCase().split("-vs-");
  if (parts.length !== 2 || parts[0] === parts[1]) return null;
  const comparable = models.filter(isComparable);
  const pair = parts.sort().map(
    (s) =>
      comparable.find((m) => m.id.toLowerCase().replace(/\//g, "--") === s) ||
      comparable.find((m) => baseSlug(m.id) === s) ||
      comparable.find((m) => slugs(m).includes(s))
  );
  return pair.every(Boolean) && pair[0] !== pair[1] ? pair : null;
}

/** Pairs between the highest scoring models, at most two models per company. */
export function topPairs(models) {
  const perCompany = {};
  const seen = new Set();
  const pool = models
    .filter(isComparable)
    .sort((a, b) => pickHeadlineBenchmark(b.benchmarks) - pickHeadlineBenchmark(a.benchmarks))
    .filter((m) => {
      const key = m.id.toLowerCase();
      if (seen.has(key)) return false;
      seen.add(key);
      perCompany[m.companyKey] = (perCompany[m.companyKey] || 0) + 1;
      return perCompany[m.companyKey] <= PER_COMPANY;
    })
    .slice(0, PAIR_POOL);
  return pool.flatMap((a, i) => pool.slice(i + 1).map((b) => [a, b]));
}

/** The same answer for any selection: who leads on score, price and context. Skips what is unknown. */
export function summarize(models) {
  if (models.length === 2 && models.every(isComparable)) return comparePair(...models);
  const lines = [];
  const rank = (value, direction) =>
    models.map((m) => ({ m, v: value(m) })).filter((r) => r.v).sort((a, b) => direction * (a.v - b.v));

  const scored = rank((m) => pickHeadlineBenchmark(m.benchmarks), -1);
  if (scored.length > 1) {
    const close = scored.filter((r) => scored[0].v - r.v <= TIE_SCORE);
    lines.push(close.length > 1
      ? `${close.map((r) => r.m.name).join(", ")} are close on Arena score, around ${Math.round(scored[0].v)}.`
      : `${scored[0].m.name} has the highest Arena score, ${Math.round(scored[0].v)}.`);
  }
  const priced = rank(blendedCost, 1);
  if (priced.length > 1 && priced[0].v < priced[1].v) {
    lines.push(`${priced[0].m.name} is the cheapest with a listed price: ${fmtPrice(priced[0].v)} per 1M tokens at a 25% input, 75% output mix.`);
  }
  const wide = rank(context, -1);
  if (wide.length > 1 && wide[0].v > wide[1].v) lines.push(`${wide[0].m.name} takes the most context: ${fmtContext(wide[0].v)} tokens.`);
  return lines;
}

/** Plain sentences that answer "which one should I use?" from the stored numbers. */
export function comparePair(a, b) {
  const [scoreA, scoreB] = [a, b].map((m) => Math.round(pickHeadlineBenchmark(m.benchmarks)));
  const [costA, costB] = [a, b].map(blendedCost);
  const lines = [];

  const gap = Math.abs(scoreA - scoreB);
  const better = scoreA >= scoreB ? a : b;
  lines.push(
    gap <= TIE_SCORE
      ? `${a.name} (${scoreA}) and ${b.name} (${scoreB}) are close on Arena score.`
      : `${better.name} has the higher Arena score, ${Math.max(scoreA, scoreB)} against ${Math.min(scoreA, scoreB)}.`
  );

  const [cheap, dear] = costA <= costB ? [a, b] : [b, a];
  const [low, high] = [Math.min(costA, costB), Math.max(costA, costB)];
  if (low === high) lines.push(`Both cost ${fmtPrice(low)} per 1M tokens at a 25% input, 75% output mix.`);
  else lines.push(`${cheap.name} is cheaper: ${fmtPrice(low)} against ${fmtPrice(high)} for ${dear.name} per 1M tokens at a 25% input, 75% output mix.`);

  const [ctxA, ctxB] = [fmtContext(context(a)), fmtContext(context(b))];
  if (ctxA === ctxB) lines.push(`Both have a ${ctxA} token context window.`);
  else {
    const [wide, wideCtx, otherCtx] = context(a) > context(b) ? [a, ctxA, ctxB] : [b, ctxB, ctxA];
    lines.push(`${wide.name} takes more context: ${wideCtx} tokens against ${otherCtx}.`);
  }
  return lines;
}

/** Models that fit the monthly budget, highest Arena score first. Token volumes are in millions. */
export function findModels(models, { input, output, budget, minContext = 0, openOnly = false }) {
  const seen = new Set();
  return models
    .filter((m) => isComparable(m) && context(m) >= minContext)
    .filter((m) => !openOnly || m.architecture_specs.disclosure === "open_weight")
    .map((model) => ({
      model,
      score: pickHeadlineBenchmark(model.benchmarks),
      cost: input * model.pricing[0].input_price_per_m + output * model.pricing[0].output_price_per_m
    }))
    .filter((r) => r.cost <= budget)
    .sort((a, b) => b.score - a.score || a.cost - b.cost)
    .filter(({ model }) => !seen.has(model.id.toLowerCase()) && seen.add(model.id.toLowerCase()));
}

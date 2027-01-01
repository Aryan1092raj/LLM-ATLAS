/** Ranking pages at /rankings/<slug>. Each one uses a single Arena board, so scores share a scale. */
export const RANKINGS = {
  overall: { benchmark: "Arena-ELO", heading: "Best LLMs overall", topic: "general chat" },
  coding: { benchmark: "Arena-ELO-Coding", heading: "Best LLMs for coding", topic: "coding prompts" },
  math: { benchmark: "Arena-ELO-Math", heading: "Best LLMs for math", topic: "math prompts" },
  "creative-writing": { benchmark: "Arena-ELO-Creative-Writing", heading: "Best LLMs for creative writing", topic: "creative writing prompts" },
  "instruction-following": { benchmark: "Arena-ELO-Instruction-Following", heading: "Best LLMs for following instructions", topic: "instruction following prompts" },
  agents: { benchmark: "Arena-Agent", heading: "Best LLMs for agent tasks", topic: "agent tasks" }
};

export const benchmarkRow = (model, name) => (model.benchmarks || []).find((b) => b.benchmark_name === name) || null;

/** Models with a published score on one board, best first: [{ model, row }]. Hand-entered scores have no source to check. */
export function rankModels(models, benchmark) {
  return models
    .map((model) => ({ model, row: benchmarkRow(model, benchmark) }))
    .filter(({ row }) => row?.score != null && row.source !== "seed/manual")
    .sort((a, b) => b.row.score - a.row.score);
}

/**
 * Compares the published intervals of two rows of the same board.
 * "above" or "below" only when the intervals do not touch; null when either has no interval.
 */
export function compareIntervals(a, b) {
  if ([a?.score_lower, a?.score_upper, b?.score_lower, b?.score_upper].some((v) => v == null)) return null;
  if (a.score_lower > b.score_upper) return "above";
  if (a.score_upper < b.score_lower) return "below";
  return "overlap";
}

/**
 * Cost in USD. Token counts are in millions. `cached` is the part of `input` read from cache;
 * it costs the full input price when the provider publishes no cache price.
 */
export function workloadCost(model, { input = 0, output = 0, cached = 0 }) {
  const p = model?.pricing?.[0];
  if (!p || p.delisted || p.input_price_per_m == null || p.output_price_per_m == null) return null;
  const read = Math.min(cached, input);
  return (input - read) * p.input_price_per_m
    + read * (p.cache_read_price_per_m ?? p.input_price_per_m)
    + output * p.output_price_per_m;
}

/** Models no other model beats on both workload cost and score, cheapest first: [{ model, row, cost }]. */
export function bestValue(models, benchmark, workload) {
  let best = -Infinity;
  return rankModels(models, benchmark)
    .map((r) => ({ ...r, cost: workloadCost(r.model, workload) }))
    .filter((r) => r.cost != null)
    .sort((a, b) => a.cost - b.cost || b.row.score - a.row.score)
    .filter((r) => {
      if (r.row.score <= best) return false;
      best = r.row.score;
      return true;
    });
}

/** Points below the top score that still count as near the top. Arena ELO scale only. */
export const NEAR_TOP_RANGE = 100;

/** Priced models within `range` points of the board's top score, cheapest first: [{ model, row, cost }]. */
export function nearTop(models, benchmark, workload, range = NEAR_TOP_RANGE) {
  const ranked = rankModels(models, benchmark);
  return ranked
    .filter((r) => r.row.score >= ranked[0].row.score - range)
    .map((r) => ({ ...r, cost: workloadCost(r.model, workload) }))
    .filter((r) => r.cost != null)
    .sort((a, b) => a.cost - b.cost || b.row.score - a.row.score);
}

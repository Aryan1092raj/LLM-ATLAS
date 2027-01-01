import { fmtContext, fmtDate, fmtScore } from "./format";
import { benchmarkRow, compareIntervals, rankModels, workloadCost } from "./rankings";

/** Pages that answer one question, straight from the data. The browser and the server both render these. */
export const ANSWER_PAGES = {
  "/cheapest-llm-api": {
    title: "Which LLM API Is Cheapest? Monthly Cost Compared — LLM Atlas",
    heading: "Which LLM API is cheapest?",
    description: "The cheapest LLM APIs at each quality level, for 10M input and 2M output tokens a month, with current OpenRouter prices and Arena scores."
  },
  "/cheapest-llm-for-repeated-context": {
    title: "Cheapest LLM With Prompt Caching — LLM Atlas",
    heading: "Which LLM is cheapest when you resend the same context?",
    description: "The cheapest LLM APIs when most of the input is cached, such as the same repo sent again: 8M cached, 2M uncached and 2M output tokens a month."
  },
  "/largest-context-window": {
    title: "Which LLM Has the Largest Context Window? — LLM Atlas",
    heading: "Which LLM has the largest context window?",
    description: "LLMs ranked by advertised context window, with API prices and Arena scores."
  },
  "/best-open-weight-llm": {
    title: "What Is the Best Open-Weight LLM? — LLM Atlas",
    heading: "What is the best open-weight LLM?",
    description: "Open-weight LLMs ranked by Arena score, with published intervals, licenses and API prices."
  }
};

const BOARD = "Arena-ELO";
const LEVELS = [1150, 1400, 1450, 1500];
const ROWS = 20;
const OPENROUTER_NOTE = "Prices are OpenRouter prices. The model maker's own price can differ.";
const SCORE_NOTE = "Arena scores come from people voting between two answers. A small gap may not be a real difference.";

const usd = (n) => `$${n.toFixed(2)}`;
const score = (model) => benchmarkRow(model, BOARD)?.score ?? null;
const scoreCell = (model) => (score(model) == null ? "—" : fmtScore(score(model), BOARD));
const names = (models) => models.map((m) => m.name).join(", ").replace(/, ([^,]*)$/, " and $1");

/** "GPT-6 has the highest score for coding prompts: 1570 (interval 1548 to 1591), published Dec 28, 2026." */
export function leaderSentence(ranked, topic, benchmark) {
  const { model, row } = ranked[0];
  const interval = row.score_lower == null || row.score_upper == null
    ? ""
    : ` (interval ${fmtScore(row.score_lower, benchmark)} to ${fmtScore(row.score_upper, benchmark)})`;
  return `${model.name} has the highest score for ${topic}: ${fmtScore(row.score, benchmark)}${interval}${row.published_at ? `, published ${fmtDate(row.published_at)}` : ""}.`;
}

/** Names the models that the published intervals do not separate from the leader. */
export function overlapSentence(ranked) {
  const close = ranked.slice(1).filter((r) => compareIntervals(r.row, ranked[0].row) === "overlap").map((r) => r.model);
  if (!close.length) return "";
  const shown = close.slice(0, 5);
  return `The intervals of ${names(shown)}${close.length > shown.length ? ` and ${close.length - shown.length} more` : ""} overlap it, so there is no clear winner.`;
}

function cheapest(models, workload, text) {
  const costed = models
    .map((model) => ({ model, cost: workloadCost(model, workload), score: score(model) }))
    // Zero means free or billed another way, such as per song.
    .filter((r) => r.cost > 0 && r.score != null)
    .sort((a, b) => a.cost - b.cost);
  const picks = LEVELS.map((level) => [level, costed.find((r) => r.score >= level)]).filter(([, r]) => r);
  if (!picks.length) return null;
  return {
    lead: `For ${text} a month: ${picks.map(([level, r]) => `${r.model.name} is cheapest at an Arena score of ${level} or more (${usd(r.cost)})`).join("; ")}.`,
    head: ["Model", "Arena score", "Monthly cost"],
    rows: costed.slice(0, ROWS).map((r) => ({ model: r.model, cells: [scoreCell(r.model), usd(r.cost)] })),
    notes: [OPENROUTER_NOTE, "Only models with an Arena score are listed.", SCORE_NOTE],
    tool: ["/calculator", "Work out the cost for your own token volume"]
  };
}

const BUILD = {
  "/cheapest-llm-api": (models) => cheapest(models, { input: 10, output: 2 }, "10M input and 2M output tokens"),
  "/cheapest-llm-for-repeated-context": (models) => {
    const answer = cheapest(models, { input: 10, cached: 8, output: 2 }, "2M uncached input, 8M cached input and 2M output tokens");
    answer?.notes.push("Assumes every cached token is read from cache. Without a published cache price, the full input price is used. Fees for storing the context are not included.");
    return answer;
  },
  "/largest-context-window": (models) => {
    const context = (m) => m.architecture_specs?.context_window || 0;
    const ranked = models
      .filter((m) => context(m) && m.pricing?.length && !m.pricing[0].delisted)
      .sort((a, b) => context(b) - context(a) || (score(b) ?? 0) - (score(a) ?? 0));
    if (!ranked.length) return null;
    const first = ranked.filter((m) => context(m) === context(ranked[0]));
    const best = rankModels(models, BOARD).find(({ model }) => context(model) >= 1e6)?.model;
    return {
      lead: `${names(first.slice(0, 3))}${first.length > 3 ? ` and ${first.length - 3} more` : ""} ${first.length > 1 ? "have" : "has"} the largest advertised context window we track: ${fmtContext(context(first[0]))} tokens.${best ? ` Of the models that take 1M tokens or more, ${best.name} has the highest Arena score (${scoreCell(best)}).` : ""}`,
      head: ["Model", "Context window", "Arena score"],
      rows: ranked.slice(0, ROWS).map((model) => ({ model, cells: [`${context(model).toLocaleString("en-US")} tokens`, scoreCell(model)] })),
      notes: ["This is the advertised limit. It does not show how well a model uses a long context, which we do not measure."],
      tool: ["/finder", "Find a model by context window and budget"]
    };
  },
  "/best-open-weight-llm": (models) => {
    const ranked = rankModels(models.filter((m) => m.architecture_specs?.disclosure === "open_weight"), BOARD);
    if (!ranked.length) return null;
    return {
      lead: `Among open-weight models, ${leaderSentence(ranked, "general prompts", BOARD)} ${overlapSentence(ranked)}`.trim(),
      head: ["Model", "Arena score", "License"],
      rows: ranked.slice(0, ROWS).map(({ model }) => ({ model, cells: [scoreCell(model), model.architecture_specs.license || "Not stated"] })),
      notes: ["Open weight means the model files can be downloaded. Check the license before commercial use.", SCORE_NOTE],
      tool: ["/rankings", "See rankings for coding, math and agents"]
    };
  }
};

/** { lead, head, rows: [{ model, cells }], notes, tool: [path, label] }, or null without data. */
export const answerFor = (path, models) => BUILD[path](models);

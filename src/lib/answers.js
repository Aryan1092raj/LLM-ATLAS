import { INDIA_GST, fmtContext, fmtDate, fmtPrice, fmtRupees, fmtScore } from "./format";
import { energyRows, priceEvents } from "./measurements";
import { compareIntervals, rankModels, workloadCost } from "./rankings";

/** Pages that answer one question, straight from the data. The browser and the server both render these. */
export const ANSWER_PAGES = {
  "/cheapest-llm-api": {
    title: "Which LLM API Is Cheapest? Monthly Cost Compared — LLM Atlas",
    heading: "Which LLM API is cheapest?",
    description: "The cheapest LLM APIs at each quality level, for 10M input and 2M output tokens a month, with current OpenRouter prices and Arena scores."
  },
  "/llm-api-pricing-india": {
    title: "LLM API Pricing in India: Rupees and GST — LLM Atlas",
    heading: "What do LLM APIs cost in India?",
    description: "LLM API prices in Indian rupees per 1M tokens, with the monthly cost before and after 18% GST, and Arena scores."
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
  },
  "/llm-price-changes": {
    title: "LLM API Price Changes: Cuts and Increases — LLM Atlas",
    heading: "Which LLM API prices changed?",
    description: "A dated log of LLM API price cuts and increases on OpenRouter, with the old price, the new price and the effect on a monthly bill."
  },
  "/llm-energy-use": {
    title: "Which LLM Uses the Least Energy? — LLM Atlas",
    heading: "Which LLM uses the least energy?",
    description: "Measured energy per output token and response speed of open-weight LLMs on the same GPU, from the ML.ENERGY benchmark."
  }
};

const BOARD = "Arena-ELO";
const LEVELS = [1150, 1400, 1450, 1500];
const ROWS = 20;
const OPENROUTER_NOTE = "Prices are OpenRouter prices. The model maker's own price can differ.";
const SCORE_NOTE = "Arena scores come from people voting between two answers. A small gap may not be a real difference.";

const signed = (percent) => `${percent > 0 ? "+" : ""}${Math.round(percent)}%`;
const inOut = ([input, output]) => `${fmtPrice(input)} / ${fmtPrice(output)}`;
const joules = (r) => r.energy.joules_per_token.toFixed(2);
const usd = (n) => `$${n.toFixed(2)}`;
const score = (model) => rankModels([model], BOARD)[0]?.row.score ?? null;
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

/** Rated models by monthly cost, and the cheapest one at each score level. */
function costLevels(models, workload) {
  const costed = models
    .map((model) => ({ model, cost: workloadCost(model, workload), score: score(model) }))
    // Zero means free or billed another way, such as per song.
    .filter((r) => r.cost > 0 && r.score != null)
    .sort((a, b) => a.cost - b.cost);
  const picks = LEVELS.map((level) => [level, costed.find((r) => r.score >= level)]).filter(([, r]) => r);
  return { costed, picks };
}

function cheapest(models, workload, text) {
  const { costed, picks } = costLevels(models, workload);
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
  "/llm-api-pricing-india": (models, measurements) => {
    const fx = measurements?.fx;
    const { costed, picks } = costLevels(models, { input: 10, output: 2 });
    if (!fx || !picks.length) return null;
    const rupees = (dollars) => fmtRupees(dollars * fx.usd_inr);
    const withGst = (dollars) => rupees(dollars * (1 + INDIA_GST));
    return {
      lead: `For 10M input and 2M output tokens a month, with 18% GST: ${picks.map(([level, r]) => `${r.model.name} is cheapest at an Arena score of ${level} or more (${withGst(r.cost)})`).join("; ")}.`,
      head: ["Model", "Monthly cost", "With 18% GST", "Input per 1M", "Output per 1M", "Arena score"],
      rows: costed.slice(0, ROWS).map(({ model, cost }) => ({
        model,
        cells: [rupees(cost), withGst(cost), rupees(model.pricing[0].input_price_per_m), rupees(model.pricing[0].output_price_per_m), scoreCell(model)]
      })),
      notes: [
        `Converted from US dollars at ₹${fx.usd_inr} per dollar, the reference rate for ${fmtDate(fx.date)} (frankfurter.dev). Your bank or card rate will differ, and card and platform fees are not included.`,
        "GST is an estimate at 18%. Who pays it, and whether you can claim it back, depends on your registration and the provider.",
        "Sarvam AI sells its models directly in rupees. They are not in this table because we have no OpenRouter price for them. See sarvam.ai for its rates.",
        OPENROUTER_NOTE,
        SCORE_NOTE
      ],
      tool: ["/calculator?currency=inr", "Work out your own monthly cost in rupees"]
    };
  },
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
  },
  "/llm-price-changes": (models, measurements) => {
    const { events, tracked, since } = priceEvents(models, measurements);
    if (!events.length) return null;
    const latest = events.filter((e) => e.date === events[0].date);
    const cuts = latest.filter((e) => e.percent < 0);
    const rises = latest.filter((e) => e.percent > 0);
    const extreme = (list, label) => list.length ? ` Biggest ${label}: ${list[0].model.name} (${signed(list[0].percent)}).` : "";
    return {
      lead: `On ${fmtDate(latest[0].date)} we recorded ${cuts.length} price ${cuts.length === 1 ? "cut" : "cuts"} and ${rises.length} ${rises.length === 1 ? "increase" : "increases"} on OpenRouter.${extreme(cuts, "cut")}${extreme([...rises].reverse(), "increase")} Since ${fmtDate(since)}, ${new Set(events.map((e) => e.model.id)).size} of ${tracked} tracked models changed price.`,
      head: ["Model", "Detected", "Old price", "New price", "Bill change"],
      rows: events.map((e) => ({ model: e.model, cells: [fmtDate(e.date), inOut(e.before), inOut(e.after), signed(e.percent)] })),
      notes: [
        "Prices are input / output per 1M tokens. The bill change is for 10M input and 2M output tokens a month.",
        "These are OpenRouter's listed prices. A change can mean that OpenRouter lists another provider for the model, not that the model maker changed its price.",
        "We check about once a week, so a change may have happened some days before the date shown, and short changes can be missed."
      ],
      tool: ["/calculator", "Work out your own monthly cost"],
      arena: false
    };
  },
  "/llm-energy-use": (models, measurements) => {
    const rows = energyRows(models, measurements);
    if (!rows.length) return null;
    const [first] = rows;
    const last = rows[rows.length - 1];
    return {
      lead: `Of ${rows.length} open-weight models measured on ${first.energy.gpu_model} GPUs, ${first.model.name} uses the least energy: ${joules(first)} joules per output token. ${last.model.name} uses the most, at ${joules(last)}.`,
      head: ["Model", "Joules per token", "Tokens/s per user", "GPUs", "Arena score"],
      rows: rows.map((r) => ({ model: r.model, cells: [joules(r), String(Math.round(1000 / r.energy.median_token_gap_ms)), `${r.energy.gpus} × ${r.energy.gpu_model}`, scoreCell(r.model)] })),
      notes: [
        "Source: ML.ENERGY benchmark (ml.energy/leaderboard), Apache 2.0, chat task. We did not run these tests.",
        "For each model we show the setup that used the least energy while each user still got at least 20 tokens a second. The servers were heavily loaded; a lightly loaded server uses more energy per token.",
        "Energy is for the GPUs only. Closed models are missing because their makers do not publish this. These speeds are not the speeds of hosted APIs."
      ],
      tool: ["/best-open-weight-llm", "See open-weight models by Arena score"]
    };
  }
};

/** { lead, head, rows: [{ model, cells }], notes, tool: [path, label], arena: false when no Arena score is shown }, or null without data. */
export const answerFor = (path, models, measurements) => BUILD[path](models, measurements);

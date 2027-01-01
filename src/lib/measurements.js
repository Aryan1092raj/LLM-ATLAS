import { fmtDate, fmtPrice } from "./format";
import { workloadCost } from "./rankings";

/** Readers for public/measurements.json. The browser and the server both use these. */

const BILL = { input: 10, output: 2 };
const bill = ([input, output]) => workloadCost({ pricing: [{ input_price_per_m: input, output_price_per_m: output }] }, BILL);

/** Every recorded price change, newest day first, then from the biggest cut to the biggest increase. */
export function priceEvents(models, measurements) {
  const history = measurements?.price_history || {};
  const tracked = models.filter((m) => history[m.id]);
  const events = tracked.flatMap((model) =>
    history[model.id].slice(1).map(([date, ...after], i) => {
      const before = history[model.id][i].slice(1);
      return { model, date, before, after, percent: (bill(after) / bill(before) - 1) * 100 };
    })
  ).filter((e) => Number.isFinite(e.percent));
  events.sort((a, b) => b.date.localeCompare(a.date) || a.percent - b.percent);
  const since = tracked.map((m) => history[m.id][0][0]).sort()[0];
  return { events, tracked: tracked.length, since };
}

/** Models with an energy result, lowest energy first. */
export function energyRows(models, measurements) {
  const found = measurements?.energy?.models || {};
  return models
    .filter((m) => found[m.id])
    .map((model) => ({ model, energy: found[model.id] }))
    .sort((a, b) => a.energy.joules_per_token - b.energy.joules_per_token);
}

export function measurementsFor(model, measurements) {
  const bedrock = measurements?.bedrock;
  const energy = measurements?.energy;
  return {
    history: measurements?.price_history?.[model.id] || [],
    bedrock: bedrock?.models[model.id] && { ...bedrock, ...bedrock.models[model.id] },
    energy: energy?.models[model.id] && { ...energy, ...energy.models[model.id] }
  };
}

/** Small tables for a model page: [{ title, head, rows, note, source }]. */
export function measurementRows({ history, bedrock, energy }) {
  const tables = [];
  if (history.length > 1) {
    tables.push({
      title: "Price history",
      head: ["First seen", "Input / 1M", "Output / 1M"],
      rows: [...history].reverse().map(([date, input, output]) => [fmtDate(date), fmtPrice(input), fmtPrice(output)]),
      note: "OpenRouter's listed price, checked about once a week.",
      source: "https://openrouter.ai/models"
    });
  }
  if (bedrock) {
    tables.push({
      title: "Amazon Bedrock price",
      head: ["Region", "Input / 1M", "Output / 1M"],
      rows: [[bedrock.region, fmtPrice(bedrock.input_price_per_m), fmtPrice(bedrock.output_price_per_m)]],
      note: `Standard on-demand price, checked ${fmtDate(bedrock.fetched_at)}.`,
      source: bedrock.source_url
    });
  }
  if (energy) {
    tables.push({
      title: "Energy and speed",
      head: ["Joules per token", "Tokens per second, per user", "Hardware"],
      rows: [[energy.joules_per_token.toFixed(2), String(Math.round(1000 / energy.median_token_gap_ms)), `${energy.gpus} × ${energy.gpu_model}`]],
      note: `ML.ENERGY benchmark, chat task, ${energy.concurrent_requests} requests at once. Hosted APIs run at other speeds.`,
      source: energy.source_url
    });
  }
  return tables;
}

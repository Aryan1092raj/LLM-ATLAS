import { answerFor } from "./answers";
import { measurementRows, measurementsFor, priceEvents } from "./measurements";

const models = ["a/one", "a/two", "a/free"].map((id) => ({ id, name: id.slice(2), benchmarks: [] }));
const energy = (joules) => ({ joules_per_token: joules, median_token_gap_ms: 40, gpus: 1, gpu_model: "B200", concurrent_requests: 8 });
const data = {
  price_history: {
    "a/one": [["2026-12-23", 1, 5], ["2026-12-28", 0.5, 2.5], ["2027-01-01", 1, 5]],
    "a/two": [["2026-12-23", 2, 2], ["2027-01-01", 1, 1]],
    "a/free": [["2026-12-23", 0, 0], ["2027-01-01", 1, 1]],
    "a/gone": [["2026-12-23", 1, 1], ["2027-01-01", 2, 2]]
  },
  energy: { source_url: "https://example.com", models: { "a/one": energy(0.9), "a/two": energy(0.1) } }
};

test("price events run from newest to oldest and skip free and removed models", () => {
  const { events, tracked, since } = priceEvents(models, data);
  expect(events.map((e) => [e.model.id, e.date, Math.round(e.percent)])).toEqual([
    ["a/two", "2027-01-01", -50], ["a/one", "2027-01-01", 100], ["a/one", "2026-12-28", -50]
  ]);
  expect([tracked, since]).toEqual([3, "2026-12-23"]);
});

test("the price page names the biggest cut and increase of the latest day", () => {
  const { lead } = answerFor("/llm-price-changes", models, data);
  expect(lead).toContain("1 price cut and 1 increase");
  expect(lead).toContain("Biggest cut: two (-50%). Biggest increase: one (+100%).");
  expect(lead).toContain("2 of 3 tracked models");
});

test("the energy page puts the lowest energy first", () => {
  expect(answerFor("/llm-energy-use", models, data).rows.map((r) => [r.model.id, r.cells[0], r.cells[1]])).toEqual([["a/two", "0.10", "25"], ["a/one", "0.90", "25"]]);
});

test("missing measurements give no answer and no tables", () => {
  expect(answerFor("/llm-price-changes", models, null)).toBeNull();
  expect(answerFor("/llm-energy-use", models, undefined)).toBeNull();
  expect(measurementRows(measurementsFor(models[0], null))).toEqual([]);
  expect(measurementRows(measurementsFor(models[0], data)).map((t) => t.title)).toEqual(["Price history", "Energy and speed"]);
});

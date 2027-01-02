import { ANSWER_PAGES, answerFor, leaderSentence, overlapSentence } from "./answers";

const model = (name, score, price, specs = {}, bounds = {}) => ({
  id: `acme/${name}`,
  name,
  pricing: [{ provider: "openrouter", input_price_per_m: price[0], output_price_per_m: price[1], cache_read_price_per_m: price[2] }],
  benchmarks: score ? [{ benchmark_name: "Arena-ELO", score, source: "lmarena-hf", ...bounds }] : [],
  architecture_specs: specs
});

const models = [
  model("Small", 1200, [0.1, 0.1], { context_window: 1000, disclosure: "open_weight" }),
  model("Cached", 1210, [0.15, 0.1, 0.01], { context_window: 2000000 }),
  model("Big", 1510, [5, 10], { context_window: 1000000 }),
  model("Song", 1600, [0, 0], {}),
  model("Unrated", null, [0.01, 0.01], { context_window: 500 })
];

test("names the cheapest rated model at each level and skips free and unrated ones", () => {
  const { lead, rows } = answerFor("/cheapest-llm-api", models);
  expect(lead).toContain("Small is cheapest at an Arena score of 1150 or more ($1.20)");
  expect(lead).toContain("Big is cheapest at an Arena score of 1500 or more ($70.00)");
  expect(rows.map((r) => r.model.name)).toEqual(["Small", "Cached", "Big"]);
});

test("converts to rupees and adds GST, and needs an exchange rate", () => {
  const { lead, rows } = answerFor("/llm-api-pricing-india", models, { fx: { usd_inr: 90, date: "2026-12-31" } });
  expect(lead).toContain("Small is cheapest at an Arena score of 1150 or more (₹127.44)");
  expect(rows.find((r) => r.model.name === "Big").cells).toEqual(["₹6,300", "₹7,434", "₹450.00", "₹900.00", "1510"]);
  expect(answerFor("/llm-api-pricing-india", models, {})).toBeNull();
});

test("a cache price can change the cheapest model", () => {
  expect(answerFor("/cheapest-llm-for-repeated-context", models).rows[0].model.name).toBe("Cached");
});

test("context and open-weight answers lead with the right model", () => {
  const context = answerFor("/largest-context-window", models).lead;
  expect(context).toMatch(/^Cached has the largest/);
  expect(context).toContain("Big has the highest Arena score");
  expect(answerFor("/best-open-weight-llm", models).rows.map((r) => r.model.name)).toEqual(["Small"]);
});

test("says when intervals leave no clear winner", () => {
  const ranked = [["A", 100, 90, 110], ["B", 95, 85, 105], ["C", 50, 40, 60]].map(([name, score, score_lower, score_upper]) => ({ model: { name }, row: { score, score_lower, score_upper } }));
  expect(leaderSentence(ranked, "tests", "X")).toMatch(/^A has the highest score for tests: 100/);
  expect(overlapSentence(ranked)).toBe("The intervals of B overlap it, so there is no clear winner.");
});

test("ignores hand-entered Arena scores, as the rankings do", () => {
  const manual = model("Manual", 1300, [0.01, 0.01], { context_window: 3000000 });
  manual.benchmarks[0].source = "seed/manual";
  expect(answerFor("/cheapest-llm-api", [...models, manual]).rows.map((r) => r.model.name)).not.toContain("Manual");
  expect(answerFor("/largest-context-window", [...models, manual]).rows[0].cells[1]).toBe("—");
});

test("every page copes with no data", () => {
  for (const path of Object.keys(ANSWER_PAGES)) expect(answerFor(path, [])).toBeNull();
});

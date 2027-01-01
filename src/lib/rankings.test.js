import { bestValue, compareIntervals, nearTop, rankModels, workloadCost } from "./rankings";

const model = (id, score, input, output, extra = {}) => ({
  id,
  benchmarks: score == null ? [] : [{ benchmark_name: "Arena-ELO", score }],
  pricing: input == null ? [] : [{ input_price_per_m: input, output_price_per_m: output, ...extra }]
});

test("ranks only models that have a score on the board", () => {
  const ids = rankModels([model("a", 1200), model("b", null), model("c", 1300)], "Arena-ELO").map((r) => r.model.id);
  expect(ids).toEqual(["c", "a"]);
});

test("calls a lead only when the intervals do not touch", () => {
  const row = (score_lower, score_upper) => ({ score_lower, score_upper });
  expect(compareIntervals(row(1310, 1330), row(1280, 1300))).toBe("above");
  expect(compareIntervals(row(1280, 1300), row(1310, 1330))).toBe("below");
  expect(compareIntervals(row(1290, 1310), row(1300, 1320))).toBe("overlap");
  expect(compareIntervals(row(1290, 1310), { score: 1300 })).toBeNull();
});

test("prices cached input at the cache price, or at the input price when there is none", () => {
  const workload = { input: 10, output: 2, cached: 5 };
  expect(workloadCost(model("a", 1, 2, 10, { cache_read_price_per_m: 0.2 }), workload)).toBeCloseTo(31);
  expect(workloadCost(model("a", 1, 2, 10), workload)).toBeCloseTo(40);
  expect(workloadCost(model("a", 1, 2, 10, { delisted: true }), workload)).toBeNull();
});

test("keeps only models that nothing cheaper matches", () => {
  const models = [model("cheap", 1200, 1, 1), model("worse", 1150, 2, 2), model("tie", 1200, 3, 3), model("top", 1400, 5, 5)];
  expect(bestValue(models, "Arena-ELO", { input: 1, output: 1 }).map((r) => r.model.id)).toEqual(["cheap", "top"]);
});

test("lists priced models near the top score, cheapest first", () => {
  const models = [
    model("top", 1500, 9, 9, { delisted: true }),
    model("dear", 1480, 5, 5),
    model("edge", 1400, 1, 1),
    model("below", 1399, 0.1, 0.1)
  ];
  expect(nearTop(models, "Arena-ELO", { input: 1, output: 1 }).map((r) => r.model.id)).toEqual(["edge", "dear"]);
  expect(nearTop([], "Arena-ELO", { input: 1, output: 1 })).toEqual([]);
});

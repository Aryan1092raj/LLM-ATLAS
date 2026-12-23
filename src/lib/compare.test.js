import { buildCatalog } from "./catalog";
import { comparePair, findModels, findPair, pairPath, topPairs } from "./compare";
import { describePage } from "./seo";

const model = (id, score, input, output, context, extra = {}) => ({
  id,
  name: id.split("/")[1],
  family: "unknown",
  benchmarks: [{ benchmark_name: "Arena-ELO", score }],
  pricing: [{ provider: "x", input_price_per_m: input, output_price_per_m: output, ...extra }],
  architecture_specs: { context_window: context, disclosure: "closed_undisclosed" }
});

const catalog = buildCatalog({
  companies: {
    acme: {
      name: "Acme",
      models: [
        model("acme/big", 1500, 10, 30, 1000000),
        model("acme/small", 1400, 1, 3, 128000),
        model("acme/gone", 1600, 1, 1, 128000, { delisted: true })
      ]
    }
  }
});
const { allModels } = catalog;
const [big, small, gone] = allModels;

test("a pair has one address in either order", () => {
  expect(pairPath(big, small)).toBe(pairPath(small, big));
  for (const path of ["/compare/big-vs-small", "/compare/small-vs-big"]) {
    expect(describePage(path, catalog)).toMatchObject({ status: 200, canonical: "/compare/big-vs-small" });
  }
});

test("unknown, repeated and delisted models have no pair page", () => {
  for (const text of ["big-vs-nope", "big-vs-big", "big", "big-vs-gone", "big-vs-small-vs-big"]) {
    expect(findPair(text, allModels)).toBeNull();
    expect(describePage(`/compare/${text}`, catalog).status).toBe(404);
  }
  expect(topPairs(allModels)).toEqual([[big, small]]);
  expect(gone.pricing[0].delisted).toBe(true);
});

test("the comparison names the better, cheaper and larger model", () => {
  const text = comparePair(big, small).join(" ");
  expect(text).toContain("big has the higher Arena score, 1500 against 1400");
  expect(text).toContain("small is cheaper");
  expect(text).toContain("big takes more context");
});

test("the finder respects budget, context and openness", () => {
  const ids = (options) => findModels(allModels, { input: 10, output: 2, budget: 1000, ...options }).map((r) => r.model.name);
  expect(ids()).toEqual(["big", "small"]);
  expect(ids({ budget: 20 })).toEqual(["small"]);
  expect(ids({ minContext: 200000 })).toEqual(["big"]);
  expect(ids({ openOnly: true })).toEqual([]);
});

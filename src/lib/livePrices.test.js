import { applyLivePrices } from "./livePrices";

const data = {
  companies: {
    acme: {
      name: "Acme",
      models: [
        {
          id: "acme/one-5.1",
          pricing: [
            { provider: "DeepInfra", input_price_per_m: 9 },
            { provider: "openrouter", input_price_per_m: 1, output_price_per_m: 2 },
          ],
          architecture_specs: { context_window: 1000 },
        },
        { id: "One", aliases: ["Acme/One-5"], pricing: [], architecture_specs: { context_window: null } },
        { id: "acme/gone", pricing: [{ provider: "openrouter", input_price_per_m: 7 }] },
      ],
    },
  },
};

test("overlays live prices by exact id or alias and keeps everything else", () => {
  const out = applyLivePrices(data, { "acme/one-5.1": [3, 4, 5000], "acme/one-5": [0, 0, 8000] }, "2026-12-31T00:00:00Z");
  const [a, b, c] = out.companies.acme.models;

  expect(a.pricing[1]).toMatchObject({ provider: "openrouter", input_price_per_m: 3, output_price_per_m: 4, fetched_at: "2026-12-31T00:00:00Z" });
  expect(a.pricing[0]).toEqual({ provider: "DeepInfra", input_price_per_m: 9 });
  expect(a.architecture_specs.context_window).toBe(1000);
  expect(b.pricing[0]).toMatchObject({ input_price_per_m: 0, output_price_per_m: 0 });
  expect(b.architecture_specs.context_window).toBe(8000);
  expect(c).toBe(data.companies.acme.models[2]);
  expect(data.companies.acme.models[0].pricing[1].input_price_per_m).toBe(1);
});

test("live overlay preserves cache prices already in data.json", () => {
  const priced = { companies: { a: { models: [{ id: "a/b", pricing: [{ provider: "openrouter", input_price_per_m: 2, output_price_per_m: 4, cache_read_price_per_m: 0.2, cache_write_price_per_m: 1 }] }] } } };
  expect(applyLivePrices(priced, { "a/b": [3, 5, 100] }, "2027-01-01T00:00:00Z").companies.a.models[0].pricing[0]).toMatchObject({ cache_read_price_per_m: 0.2, cache_write_price_per_m: 1 });
});

test("stored prices remain unchanged when no live response is available", () => {
  expect(data.companies.acme.models[0].pricing[1]).toEqual({ provider: "openrouter", input_price_per_m: 1, output_price_per_m: 2 });
  expect(data.live_prices_fetched_at).toBeUndefined();
});

test("a live cache price replaces the stored one, also when it was withdrawn", () => {
  const priced = { companies: { a: { models: [{ id: "a/b", pricing: [{ provider: "openrouter", input_price_per_m: 2, output_price_per_m: 4, cache_read_price_per_m: 0.2 }] }] } } };
  const cachePrice = (live) => applyLivePrices(priced, { "a/b": live }, "2027-01-01T00:00:00Z").companies.a.models[0].pricing[0].cache_read_price_per_m;
  expect(cachePrice([1, 4, 100, 0.05])).toBe(0.05);
  expect(cachePrice([1, 4, 100, null])).toBeNull();
});

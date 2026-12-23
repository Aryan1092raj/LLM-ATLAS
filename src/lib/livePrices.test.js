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
  const out = applyLivePrices(data, { "acme/one-5.1": [3, 4, 5000], "acme/one-5": [0, 0, 8000] });
  const [a, b, c] = out.companies.acme.models;

  expect(a.pricing[1]).toMatchObject({ provider: "openrouter", input_price_per_m: 3, output_price_per_m: 4 });
  expect(a.pricing[0]).toEqual({ provider: "DeepInfra", input_price_per_m: 9 });
  expect(a.architecture_specs.context_window).toBe(1000);
  expect(b.pricing[0]).toMatchObject({ input_price_per_m: 0, output_price_per_m: 0 });
  expect(b.architecture_specs.context_window).toBe(8000);
  expect(c).toBe(data.companies.acme.models[2]);
  expect(data.companies.acme.models[0].pricing[1].input_price_per_m).toBe(1);
});

import { onRequest } from "../../functions/sitemap.xml";

const data = {
  last_updated: "2026-12-01",
  companies: {
    acme: {
      name: "Acme",
      models: ["one", "two"].map((name) => ({
        id: `acme/${name}`,
        name,
        family: "dense",
        _added_at: "2026-11-01",
        pricing: [{ provider: "openrouter", input_price_per_m: 1, output_price_per_m: 2, fetched_at: "2026-12-01" }],
        benchmarks: [],
        architecture_specs: { context_window: 1000 }
      }))
    }
  }
};
const measurements = { price_history: { "acme/one": [["2026-12-01", 2, 4], ["2026-12-20", 1, 2]], "acme/two": [["2026-12-25", 1, 2]] } };

const originalResponse = global.Response;
beforeAll(() => { global.Response = class { constructor(body) { this.body = body; } }; });
afterAll(() => { global.Response = originalResponse; });

async function lastmods(measurementsResponse, dataset = data) {
  const fetch = async (url) => (url.pathname === "/data.json" ? { ok: true, json: async () => dataset } : measurementsResponse());
  const { body } = await onRequest({ request: { url: "https://x.dev/sitemap.xml" }, env: { ASSETS: { fetch } } });
  return Object.fromEntries([...body.matchAll(/<loc>https:\/\/x\.dev(.*?)<\/loc>(?:<lastmod>(.*?)<\/lastmod>)?/g)].map((m) => [m[1], m[2]]));
}

test("a price change moves lastmod on the pages that show it", async () => {
  const dates = await lastmods(async () => ({ ok: true, json: async () => measurements }));
  expect(dates["/llm-price-changes"]).toBe("2026-12-20");
  expect(dates["/model/acme%2Fone"]).toBe("2026-12-20");
  expect(dates["/model/acme%2Ftwo"]).toBe("2026-12-01");
  expect(dates["/cheapest-llm-api"]).toBe("2026-12-01");
});

test("the value ranking is listed only when a priced model is near the top", async () => {
  const [one, two] = data.companies.acme.models;
  const scored = (model, score, extra) => ({ ...model, ...extra, benchmarks: [{ benchmark_name: "Arena-ELO", score, source: "lmarena-hf" }] });
  const listed = async (top) => {
    const models = [scored(one, 1500, { pricing: [] }), scored(two, top)];
    return "/rankings/value" in (await lastmods(async () => ({ ok: false }), { ...data, companies: { acme: { name: "Acme", models } } }));
  };
  expect(await listed(1450)).toBe(true);
  expect(await listed(1300)).toBe(false);
});

test("the sitemap still lists every page when measurements fail to load", async () => {
  const errors = jest.spyOn(console, "error").mockImplementation(() => {});
  const dates = await lastmods(async () => { throw new Error("down"); });
  expect(dates["/model/acme%2Fone"]).toBe("2026-12-01");
  expect(errors).toHaveBeenCalled();
  errors.mockRestore();
});

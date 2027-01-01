import { buildCatalog } from "./catalog";
import { breadcrumbJson, describePage } from "./seo";

const catalog = buildCatalog({
  companies: {
    acme: {
      name: "Acme",
      models: [
        {
          id: "acme/one",
          name: "Acme: One <script>",
          aliases: ["one-latest"],
          family: "dense",
          pricing: [{ provider: "x", input_price_per_m: 1, output_price_per_m: 2 }]
        },
        { id: "acme/empty", name: "Empty", family: "dense" }
      ]
    }
  }
});

test("model pages resolve by id, encoded id and alias to one canonical", () => {
  for (const path of ["/model/acme/one", "/model/acme%2Fone", "/model/one-latest", "/model/acme/one/"]) {
    expect(describePage(path, catalog)).toMatchObject({ status: 200, noindex: false, canonical: "/model/acme%2Fone" });
  }
});

test("unknown pages are 404 and not indexed", () => {
  for (const path of ["/model/nope", "/company/nope", "/family/nope", "/family/constructor", "/xyz", "/model/%E0%A4%A"]) {
    expect(describePage(path, catalog)).toMatchObject({ status: 404, noindex: true });
  }
});

test("missing data does not turn real pages into 404s", () => {
  expect(describePage("/model/acme/one", null).status).toBe(200);
});

test("models without prices or scores are not indexed", () => {
  expect(describePage("/model/acme/empty", catalog)).toMatchObject({ status: 200, noindex: true });
});

test("names from data sources are escaped", () => {
  const page = describePage("/model/acme/one", catalog);
  expect(page.body()).not.toContain("<script>");
  expect(breadcrumbJson("https://x.dev", page.crumbs)).not.toContain("<script>");
});

test("methodology, calculator, changelog and explore have crawlable route-specific text", () => {
  expect(describePage('/methodology', catalog).body()).toContain('not a statistical significance test');
  expect(describePage('/calculator', catalog).body()).toContain('Live prices come from OpenRouter');
  expect(describePage('/changelog', catalog).body()).toContain('Last dataset update');
  expect(describePage('/explore', catalog).body()).toContain('interactive map plots models');
  expect(describePage('/calculator', catalog).body()).not.toContain('Top models by Arena score');
});

test('rankings render top rows and unknown rankings are 404', () => {
  const ranked = buildCatalog({ companies: { x: { name: 'X', models: [{ id: 'x/a', name: 'A', benchmarks: [{ benchmark_name: 'Arena-ELO', score: 1200, score_lower: 1190, score_upper: 1210, sample_count: 42, source: 'HF', source_url: 'https://example.test', published_at: '2026-12-01' }] }] } } });
  expect(describePage('/rankings/overall', ranked).body()).toContain('1190–1210');
  expect(describePage('/rankings/nope', ranked).status).toBe(404);
  expect(describePage('/rankings/coding', ranked)).toMatchObject({ noindex: true });
});

test("answer pages keep their heading and canonical, with or without data", () => {
  for (const source of [catalog, null]) {
    const page = describePage("/cheapest-llm-api", source);
    expect(page).toMatchObject({ status: 200, canonical: "/cheapest-llm-api" });
    expect(page.body()).toContain("<h1>Which LLM API is cheapest?</h1>");
  }
});

test('catalog lookup ignores casing in primary ids and aliases', () => {
  expect(catalog.findModel('ACME/ONE')).toBe(catalog.allModels[0]);
  expect(catalog.findModel('ONE-LATEST')).toBe(catalog.allModels[0]);
});

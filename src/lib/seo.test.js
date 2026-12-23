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

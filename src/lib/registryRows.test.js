import { registryRows } from "./registryRows";
import { defaultRegistryRows } from "./registrySort.mjs";

const model = (id, downloads, extra = {}) => ({
  id,
  task: "text-generation",
  tier: "core",
  downloads,
  likes: 1,
  created_at: "2025-01-01",
  sources: [],
  ...extra
});

test("renders 50 table rows", () => {
  const html = registryRows({ total: 80, models: Array.from({ length: 50 }, (_, i) => model(`model-${i}`, i)) });
  const body = html.match(/<tbody>(.*?)<\/tbody>/)?.[1] || "";
  expect((body.match(/<tr>/g) || [])).toHaveLength(50);
});

test("escapes hostile values", () => {
  const html = registryRows({ total: 1, models: [model(`<img src=x onerror='x'>`, 9, { task: `a&b`, license: `"<script>` })] });
  expect(html).toContain("&#60;img src=x onerror=&#39;x&#39;&#62;");
  expect(html).toContain("a&#38;b");
  expect(html).toContain("&#34;&#60;script&#62;");
  expect(html).not.toContain("<img");
});

test("links only models with a page", () => {
  const html = registryRows({ total: 2, models: [model("with-page", 2, { page: "with-page" }), model("without-page", 1)] });
  expect(html).toContain('<a href="/model/with-page">with-page</a>');
  expect(html).toContain("<td>without-page</td>");
  expect(html).not.toContain('href="/model/without-page"');
});

test("links Hugging Face models to their files", () => {
  const html = registryRows({ total: 2, models: [model("acme/One", 2, { sources: ["huggingface"] }), model("acme/api", 1, { sources: ["openrouter"] })] });
  expect(html.match(/huggingface\.co[^"]*/g)).toEqual(["huggingface.co/acme/One/tree/main"]);
});

test("returns an empty string for a missing snapshot", () => {
  expect(registryRows(null)).toBe("");
  expect(registryRows(undefined)).toBe("");
});

test("uses the same order as the default ModelsPage view", () => {
  const models = [model("low", 2), model("tie-first", 8), model("missing", undefined), model("tie-second", 8)];
  const ordered = defaultRegistryRows(models);
  const html = registryRows({ total: models.length, models: ordered });
  expect(ordered.map((entry) => entry.id)).toEqual(["tie-first", "tie-second", "low", "missing"]);
  expect(html.indexOf("tie-first")).toBeLessThan(html.indexOf("tie-second"));
  expect(html.indexOf("tie-second")).toBeLessThan(html.indexOf("low"));
  expect(html.indexOf("low")).toBeLessThan(html.indexOf("missing"));
});

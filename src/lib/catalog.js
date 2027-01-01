// Sources write "OpenAI: GPT-4o" or "Qwen/Qwen3-8B"; the company is shown next to the name.
const cleanName = (name) => name.replace(/^([^:]+: |[^/ ]+\/)/, "");

/** Turns data.json into the lists the app and the edge functions both use. */
export function buildCatalog(data) {
  const companies = Object.entries(data?.companies || {}).map(([key, v]) => ({
    key,
    ...v,
    models: (v.models || []).map((m) => ({ ...m, name: cleanName(m.name) }))
  }));
  const allModels = companies.flatMap((c) =>
    c.models.map((m) => ({ ...m, companyKey: c.key, companyName: c.name, companyImage: c.image }))
  );
  const findModel = (idOrName) => {
    const query = String(idOrName || "").toLowerCase();
    return allModels.find((m) => m.id.toLowerCase() === query) || allModels.find((m) => [m.id, m.name, ...(m.aliases || [])].some((value) => String(value).toLowerCase() === query));
  };
  return { data, companies, allModels, findModel };
}

/** A page with neither prices nor scores has nothing to offer a searcher. */
export const hasUsefulData = (model) => Boolean(model.pricing?.length || model.benchmarks?.length);

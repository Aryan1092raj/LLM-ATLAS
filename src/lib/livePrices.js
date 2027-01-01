function updateModel(model, prices, fetchedAt) {
  const ids = [model.id, ...(model.aliases || [])].filter((id) => id?.includes("/"));
  const live = ids.map((id) => prices[id.toLowerCase()]).find(Boolean);
  if (!live) return model;

  const [input, output, contextWindow, cacheRead] = live;
  const fresh = {
    provider: "openrouter",
    input_price_per_m: input,
    output_price_per_m: output,
    fetched_at: fetchedAt,
    delisted: false,
  };
  const pricing = model.pricing || [];
  const known = pricing.some((p) => p.provider === "openrouter");
  const specs = model.architecture_specs || {};
  return {
    ...model,
    // Pages show pricing[0], so keep the row order.
    pricing: known
      ? pricing.map((p) => (p.provider === "openrouter" ? { ...p, ...fresh, cache_read_price_per_m: cacheRead === undefined ? p.cache_read_price_per_m : cacheRead, cache_write_price_per_m: p.cache_write_price_per_m } : p))
      : [...pricing, { ...fresh, cache_read_price_per_m: cacheRead ?? null }],
    architecture_specs: { ...specs, context_window: specs.context_window || contextWindow },
  };
}

// Returns a copy of data.json with OpenRouter prices replaced by live ones.
export function applyLivePrices(data, prices, fetchedAt) {
  const companies = Object.fromEntries(
    Object.entries(data.companies || {}).map(([key, company]) => [
      key,
      { ...company, models: (company.models || []).map((m) => updateModel(m, prices, fetchedAt)) },
    ])
  );
  return { ...data, companies, live_prices_fetched_at: fetchedAt || null };
}

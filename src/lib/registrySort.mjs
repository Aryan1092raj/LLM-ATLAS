const SORT_KEYS = {
  downloads: (model) => model.downloads,
  likes: (model) => model.likes,
  newest: (model) => Date.parse(model.created_at) || null
};

export function compareRegistryModels(a, b, sort = "downloads") {
  const key = SORT_KEYS[sort] || SORT_KEYS.downloads;
  return (key(b) ?? -1) - (key(a) ?? -1);
}

export function defaultRegistryRows(models, limit = 50) {
  return [...models].sort((a, b) => compareRegistryModels(a, b)).slice(0, limit);
}

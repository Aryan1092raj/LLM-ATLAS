const LABELS = {
  num_hidden_layers: "Layers", num_attention_heads: "Attention heads", num_key_value_heads: "Key/value heads",
  intermediate_size: "Intermediate size", hidden_size: "Hidden size",
  num_local_experts: "Experts", num_experts_per_tok: "Experts per token", attention_type: "Attention type"
  , num_experts: "Experts", num_loops: "Loops", rope_theta: "RoPE theta", expert_capacity_factor: "Expert capacity factor"
};

export function describeArchitecture(model) {
  const spec = model?.architecture_specs || {};
  const values = { ...spec };
  const components = Object.entries(LABELS)
    .filter(([key]) => values[key] != null)
    .map(([key, label]) => ({ id: key, type: key.includes("expert") ? "experts" : key.includes("layer") ? "layers" : "spec", label, value: values[key] }));
  const source_url = spec.source_url || null;
  const verified_at = spec.fetched_at || null;
  const disclosure = spec.disclosure || model?.disclosure || "undisclosed";
  const text = components.length
    ? [`Stored architecture data identifies this model as ${model?.family || "an unclassified family"}.`, `The listed design details come from ${source_url || "the stored dataset"}${verified_at ? `, checked ${verified_at}` : ""}.`]
    : [source_url ? "No source confirms published layer or component details for this model." : "The maker has not published the design details recorded here."];
  return { model_id: model?.id || null, family: model?.family || null, disclosure, confidence: model?.confidence || null, source_url, verified_at, components, connections: [], text };
}

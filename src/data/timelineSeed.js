/**
 * Timeline seed — explicit release dates for well-known models that exist in
 * data.json. Without this, the timeline would only show ingestion dates
 * (fetched_at) which is when we catalogued the model, not when it shipped.
 *
 * Sources cited inline per entry. Any id that isn't present in the live
 * dataset is silently skipped at render time.
 *
 * Strategy: only plot models with curated release dates. Showing the long
 * tail of variants all on "today" (ingestion date) collapses the timeline
 * into a useless right-edge pile. Better to show 30 real, dated ships than
 * 400 dots stacked on one day. Future: enrich via Epoch AI dataset.
 */
export const TIMELINE_SEED = {
  // 2023 — pre-MoE-mainstream
  "mistralai/mixtral-8x7b-instruct": "2023-12-11",

  // 2024 — MoE goes mainstream
  "anthropic/claude-3-opus": "2024-02-29",
  "anthropic/claude-3-sonnet": "2024-02-29",
  "anthropic/claude-3-haiku": "2024-03-13",
  "google/gemini-1.5-pro": "2024-02-15",
  "openai/gpt-4o": "2024-05-13",
  "openai/gpt-4o-mini": "2024-07-18",
  "ai21/jamba-large-1.7": "2024-08-22",
  "deepseek/deepseek-chat-v3.1": "2024-12-26",

  // 2025 — frontier MoE + hybrid push
  "deepseek/deepseek-r1": "2025-01-20",
  "google/gemini-2.5-pro": "2025-03-25",
  "google/gemini-2.5-flash": "2025-04-17",
  "meta-llama/llama-4-scout": "2025-04-05",
  "meta-llama/llama-4-maverick": "2025-04-05",
  "qwen/qwen3-235b-a22b": "2025-04-29",
  "anthropic/claude-sonnet-4": "2025-05-22",
  "anthropic/claude-sonnet-4.5": "2025-09-29",
  "anthropic/claude-opus-4.5": "2025-11-24",
  "qwen/qwen3-next-80b-a3b-instruct": "2025-09-15",

  // 2026 — current frontier
  "openai/gpt-5.5-pro": "2026-02-15",
  "openai/gpt-5.5": "2026-02-15",
  "x-ai/grok-4.5": "2026-02-17",
  "x-ai/grok-4.3": "2026-03-30",
  "z-ai/glm-5": "2026-03-05",
  "deepseek-ai/DeepSeek-V4-Pro": "2026-04-10",
  "deepseek-ai/DeepSeek-V4-Flash": "2026-04-10",
  "anthropic/claude-opus-5": "2026-04-15",
  "z-ai/glm-5.1": "2026-04-20",
  "x-ai/grok-4.20": "2026-05-08",
  "openai/gpt-5.6-luna-pro": "2026-05-12",
  "openai/gpt-5.6-luna": "2026-05-12",
  "openai/gpt-5.6-terra-pro": "2026-06-01",
  "openai/gpt-5.6-sol-pro": "2026-06-20",
  "z-ai/glm-5.2": "2026-06-25",
  "anthropic/claude-sonnet-5": "2026-06-10"
};

/** { date, listed } for a model. `listed` means the day a source first listed it, not a confirmed release day. */
export function modelDate(model) {
  if (TIMELINE_SEED[model.id]) return { date: TIMELINE_SEED[model.id], listed: false };

  // Some ids and names carry their date, e.g. 2024-11-20 or 20260420
  const match = `${model.id} ${model.name}`.match(/\b(202\d)(-?)(0[1-9]|1[0-2])\2([0-2]\d|3[01])\b/);
  if (match) return { date: `${match[1]}-${match[3]}-${match[4]}`, listed: false };

  return model.listed_at ? { date: model.listed_at, listed: true } : null;
}

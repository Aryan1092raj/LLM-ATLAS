// Slim live prices: { prices: { "<lowercased model id>": [inputPerM, outputPerM, contextWindow, cacheReadPerM] } }.
// Successful responses are cached at the edge for an hour.
export async function onRequest(context) {
  const cache = caches.default;
  const cacheKey = new URL('/api/v1/live-prices', context.request.url).toString();
  const cached = await cache.match(cacheKey);
  if (cached) return cached;

  try {
    const resp = await fetch('https://openrouter.ai/api/v1/models');
    if (!resp.ok) throw new Error(`OpenRouter returned HTTP ${resp.status}`);
    const { data } = await resp.json();

    const perMillion = (v) => Math.round(parseFloat(v) * 1e12) / 1e6;
    const prices = {};
    const byHuggingFaceId = {};
    for (const m of data) {
      const input = perMillion(m.pricing?.prompt);
      const output = perMillion(m.pricing?.completion);
      // OpenRouter uses -1 for "varies by routed model".
      if (!(input >= 0 && output >= 0)) continue;
      const cacheRead = perMillion(m.pricing?.input_cache_read);
      const live = [input, output, m.context_length ?? null, cacheRead >= 0 ? cacheRead : null];
      prices[m.id.toLowerCase()] = live;
      if (m.hugging_face_id && !m.id.includes(':')) byHuggingFaceId[m.hugging_face_id.toLowerCase()] ??= live;
    }

    const response = new Response(JSON.stringify({ fetched_at: new Date().toISOString(), prices: { ...byHuggingFaceId, ...prices } }), {
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Access-Control-Allow-Origin': '*',
        'Cache-Control': 'public, max-age=3600'
      }
    });
    context.waitUntil(cache.put(cacheKey, response.clone()));
    return response;
  } catch (err) {
    return new Response(JSON.stringify({ error: err.message }), {
      status: 502,
      headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }
    });
  }
}

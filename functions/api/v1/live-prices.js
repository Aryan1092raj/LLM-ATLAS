import { getLivePrices } from '../../lib/livePrices';

// Slim live prices: { prices: { "<lowercased model id>": [inputPerM, outputPerM, contextWindow, cacheReadPerM] } }.
// Successful responses are cached at the edge for an hour.
export async function onRequest(context) {
  return getLivePrices(context.request.url, { cache: caches.default, waitUntil: (promise) => context.waitUntil(promise) });
}

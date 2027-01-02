import { buildCatalog } from '../../../src/lib/catalog';
import { describeArchitecture } from '../../../src/lib/architecture';

export async function onRequest({ request, env }) {
  const url = new URL(request.url);
  try {
    const response = await env.ASSETS.fetch(new URL('/data.json', request.url));
    if (!response.ok) throw new Error(`data.json returned HTTP ${response.status}`);
    const catalog = buildCatalog(await response.json());
    const modelId = url.searchParams.get('model');
    const headers = { 'Content-Type': 'application/json; charset=utf-8', 'Access-Control-Allow-Origin': '*', 'Cache-Control': 'public, max-age=3600' };
    if (modelId) {
      const model = catalog.findModel(modelId);
      if (!model) return new Response(JSON.stringify({ error: 'Model not found' }), { status: 404, headers: { ...headers, 'Cache-Control': 'no-store' } });
      return new Response(JSON.stringify(describeArchitecture(model)), { headers });
    }
    const offset = Math.max(0, parseInt(url.searchParams.get('offset'), 10) || 0);
    const limit = Math.max(0, parseInt(url.searchParams.get('limit'), 10) || 0);
    const all = catalog.allModels.map(describeArchitecture).filter((a) => a.components.length);
    const models = all.slice(offset, limit ? offset + limit : undefined);
    return new Response(JSON.stringify({ version: 'v1', total: all.length, count: models.length, models }), { headers });
  } catch (err) {
    return new Response(JSON.stringify({ error: err.message }), { status: 500, headers: { 'Content-Type': 'application/json; charset=utf-8' } });
  }
}

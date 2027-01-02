import { buildCatalog } from '../../../src/lib/catalog';

const ARENA_CREDIT = { text: 'Arena scores: LMArena leaderboard dataset, CC BY 4.0', url: 'https://huggingface.co/datasets/lmarena-ai/leaderboard-dataset' };

export async function onRequest({ request, env }) {
  const url = new URL(request.url);
  const headers = { 'Content-Type': 'application/json; charset=utf-8', 'Access-Control-Allow-Origin': '*', 'Cache-Control': 'public, max-age=3600' };
  try {
    const response = await env.ASSETS.fetch(new URL('/data.json', request.url));
    if (!response.ok) throw new Error(`data.json returned HTTP ${response.status}`);
    const data = await response.json();
    const catalog = buildCatalog(data);
    const benchmark = url.searchParams.get('benchmark');
    if (!benchmark) {
      const counts = new Map();
      for (const model of catalog.allModels) for (const row of model.benchmarks || []) counts.set(row.benchmark_name, (counts.get(row.benchmark_name) || 0) + 1);
      return new Response(JSON.stringify({ version: 'v1', benchmarks: [...counts].map(([name, count]) => ({ name, count })), credit: ARENA_CREDIT }), { headers });
    }
    const offset = Math.max(0, parseInt(url.searchParams.get('offset'), 10) || 0);
    const requested = parseInt(url.searchParams.get('limit'), 10);
    const limit = Number.isFinite(requested) && requested > 0 ? requested : 100;
    const all = catalog.allModels.flatMap((model) => (model.benchmarks || []).filter((row) => row.benchmark_name === benchmark).map((row) => ({ model_id: model.id, name: model.name, score: row.score, score_lower: row.score_lower, score_upper: row.score_upper, sample_count: row.sample_count, source: row.source, source_url: row.source_url, published_at: row.published_at, cost_per_task_p50: row.cost_per_task_p50 })) ).sort((a, b) => b.score - a.score);
    const results = all.slice(offset, offset + limit);
    return new Response(JSON.stringify({ version: 'v1', benchmark, total: all.length, count: results.length, results, credit: ARENA_CREDIT }), { headers });
  } catch (err) {
    return new Response(JSON.stringify({ error: err.message }), { status: 500, headers: { 'Content-Type': 'application/json; charset=utf-8' } });
  }
}

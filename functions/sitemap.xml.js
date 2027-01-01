import { buildCatalog, hasUsefulData } from '../src/lib/catalog';
import { pairPath, topPairs } from '../src/lib/compare';
import { STATIC_PAGES } from '../src/lib/seo';
import { FAMILY_CONTENT } from '../src/data/familyContent';
import { RANKINGS, rankModels, bestValue } from '../src/lib/rankings';
import { measurementsFor, priceEvents } from '../src/lib/measurements';

export async function onRequest({ request, env }) {
  const { origin } = new URL(request.url);
  const resp = await env.ASSETS.fetch(new URL('/data.json', origin));
  if (!resp.ok) return new Response('data.json unavailable', { status: 502 });
  const data = await resp.json();
  const { companies, allModels } = buildCatalog(data);
  const measurements = await loadMeasurements(env, origin);
  const measured = {
    '/llm-price-changes': priceEvents(allModels, measurements).events[0]?.date,
    '/llm-energy-use': measurements?.energy?.fetched_at
  };
  const rows = [];
  const add = (path, lastmod) => rows.push({ path, lastmod: validDate(lastmod) });
  for (const path of Object.keys(STATIC_PAGES)) add(path, newest([data.last_updated, measured[path]]));
  if (rankModels(allModels, RANKINGS.overall.benchmark).length) add('/rankings', data.last_updated);
  if (bestValue(allModels, 'Arena-ELO', { input: 10, output: 2 }).length) add('/rankings/value', data.last_updated);
  for (const [slug, entry] of Object.entries(RANKINGS)) if (rankModels(allModels, entry.benchmark).length) add(`/rankings/${slug}`, data.last_updated);
  add('/models', null);
  for (const id of Object.keys(FAMILY_CONTENT)) add(`/family/${id}`, null);
  for (const [a, b] of topPairs(allModels)) add(pairPath(a, b, allModels), newestModelDate([a, b]));
  for (const company of companies.filter((c) => c.models.some(hasUsefulData))) add(`/company/${encodeURIComponent(company.key)}`, data.last_updated);
  for (const model of allModels.filter(hasUsefulData)) add(`/model/${encodeURIComponent(model.id)}`, newest([newestModelDate([model]), ...measurementDates(model, measurements)]));
  const unique = new Map(rows.map((row) => [row.path, row]));
  const urls = [...unique.values()].map(({ path, lastmod }) => `<url><loc>${xml(origin + path)}</loc>${lastmod ? `<lastmod>${lastmod}</lastmod>` : ''}</url>`);
  return new Response(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join('\n')}\n</urlset>\n`, { headers: { 'Content-Type': 'application/xml; charset=utf-8', 'Cache-Control': 'public, max-age=3600' } });
}

function validDate(value) {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.valueOf()) ? null : date.toISOString().slice(0, 10);
}
async function loadMeasurements(env, origin) {
  try {
    const resp = await env.ASSETS.fetch(new URL('/measurements.json', origin));
    return resp.ok ? await resp.json() : null;
  } catch (err) {
    console.error('measurements.json unavailable; sitemap uses data.json dates only', err);
    return null;
  }
}
function newest(dates) {
  return dates.filter(Boolean).sort().at(-1) || null;
}
function measurementDates(model, measurements) {
  const { history, bedrock, energy } = measurementsFor(model, measurements);
  return [history.length > 1 ? history.at(-1)[0] : null, bedrock?.fetched_at, energy?.fetched_at];
}
function newestModelDate(models) {
  return models.flatMap((model) => [model._added_at, ...(model.pricing || []).map((p) => p.fetched_at), ...(model.benchmarks || []).map((b) => b.fetched_at), model.architecture_specs?.fetched_at]).filter(Boolean).sort().at(-1) || null;
}
function xml(value) {
  return String(value).replace(/[<>&'" ]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', "'": '&apos;', '"': '&quot;', ' ': '%20' })[c]);
}

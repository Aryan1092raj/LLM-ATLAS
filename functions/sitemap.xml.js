import { buildCatalog, hasUsefulData } from '../src/lib/catalog';
import { pairPath, topPairs } from '../src/lib/compare';
import { STATIC_PAGES } from '../src/lib/seo';
import { FAMILY_CONTENT } from '../src/data/familyContent';

// Lists every page for search engines. Built from data.json, so new models appear by themselves.
export async function onRequest({ request, env }) {
  const { origin } = new URL(request.url);
  const resp = await env.ASSETS.fetch(new URL('/data.json', origin));
  if (!resp.ok) return new Response('data.json unavailable', { status: 502 });
  const { companies, allModels } = buildCatalog(await resp.json());

  const paths = [
    ...Object.keys(STATIC_PAGES),
    ...Object.keys(FAMILY_CONTENT).map((id) => `/family/${id}`),
    ...topPairs(allModels).map(([a, b]) => pairPath(a, b)),
    ...companies.map((c) => `/company/${encodeURIComponent(c.key)}`),
    ...allModels.filter(hasUsefulData).map((m) => `/model/${encodeURIComponent(m.id)}`)
  ];

  const urls = paths.map((p) => `<url><loc>${origin}${p.replace(/&/g, '&amp;').replace(/'/g, '&apos;')}</loc></url>`);
  return new Response(
    `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join('\n')}\n</urlset>\n`,
    { headers: { 'Content-Type': 'application/xml; charset=utf-8', 'Cache-Control': 'public, max-age=3600' } }
  );
}

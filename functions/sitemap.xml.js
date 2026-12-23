const STATIC_PATHS = ['/', '/compare', '/calculator', '/families', '/timeline', '/methodology', '/changelog'];

// Lists every page for search engines. Built from data.json, so new models appear by themselves.
export async function onRequest({ request, env }) {
  const { origin } = new URL(request.url);
  const resp = await env.ASSETS.fetch(new URL('/data.json', origin));
  if (!resp.ok) return new Response('data.json unavailable', { status: 502 });
  const data = await resp.json();

  const paths = [...STATIC_PATHS, ...(data.families || []).map((f) => `/family/${f.id || f}`)];
  for (const [key, company] of Object.entries(data.companies)) {
    paths.push(`/company/${encodeURIComponent(key)}`);
    for (const model of company.models || []) paths.push(`/model/${encodeURIComponent(model.id)}`);
  }

  const urls = paths.map((p) => `<url><loc>${origin}${p.replace(/&/g, '&amp;').replace(/'/g, '&apos;')}</loc></url>`);
  return new Response(
    `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join('\n')}\n</urlset>\n`,
    { headers: { 'Content-Type': 'application/xml; charset=utf-8', 'Cache-Control': 'public, max-age=3600' } }
  );
}

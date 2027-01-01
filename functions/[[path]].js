import { buildCatalog } from '../src/lib/catalog';
import { breadcrumbJson, canonicalUrlTag, dataNote, describePage, escapeHtml } from '../src/lib/seo';
import { applyLivePrices } from '../src/lib/livePrices';
import { registryRows } from '../src/lib/registryRows';
import { getLivePrices } from './lib/livePrices';

/**
 * Serves every page with its own title, description and readable HTML inside #root,
 * so search engines see the content without running JavaScript. React replaces it on load.
 */
export async function onRequest(context) {
  const { request, env } = context;
  const url = new URL(request.url);

  // App routes can contain dots too: /model/openai/gpt-5.1
  const isAppRoute = /^\/(model|family|company)\//.test(url.pathname);
  if (!isAppRoute && url.pathname.includes('.')) {
    const asset = await env.ASSETS.fetch(request);
    // Pages answers a missing file with the app shell and status 200.
    const isShell = asset.status === 200 && (asset.headers.get('Content-Type') || '').includes('text/html');
    if (!isShell || url.pathname.endsWith('.html')) return asset;
  }

  // No conditional headers here: a 304 for the shell would hide changed data.
  const shell = await env.ASSETS.fetch(new Request(new URL('/', url), { method: request.method === 'HEAD' ? 'HEAD' : 'GET' }));
  if (!shell.ok) return shell;

  let catalog = await loadCatalog(env, url);
  let pricesFetchedAt = null;
  if (catalog) {
    const controller = new AbortController();
    let timeout;
    try {
      const liveResponse = await Promise.race([
        getLivePrices(request.url, { cache: caches.default, waitUntil: (promise) => context.waitUntil(promise), fetcher: (input) => fetch(input, { signal: controller.signal }) }),
        new Promise((resolve) => { timeout = setTimeout(() => { controller.abort(); resolve(null); }, 2000); })
      ]);
      if (liveResponse?.ok) {
        const live = await liveResponse.json();
        if (live.prices) {
          catalog = { ...buildCatalog(applyLivePrices(catalog.data, live.prices, live.fetched_at)), measurements: catalog.measurements };
          pricesFetchedAt = live.fetched_at || null;
        }
      }
    } catch (err) {
      console.error('live prices unavailable', err);
    } finally {
      clearTimeout(timeout);
    }
  }
  const page = describePage(url.pathname, catalog);
  const text = page.body();
  const rows = page.canonical === '/models' ? registryRows(await loadJson(env, url, '/registry-snapshot.json')) : '';
  const body = text && text + rows + dataNote(page, catalog, pricesFetchedAt);
  const content = (value) => ({ element: (el) => { el.setAttribute('content', value); } });

  const html = new HTMLRewriter()
    .on('title', { element: (el) => { el.setInnerContent(page.title); } })
    .on('link[rel="canonical"]', { element: (el) => { if (page.canonical) el.setAttribute('href', url.origin + page.canonical); else el.remove(); } })
    .on('meta[property="og:title"], meta[name="twitter:title"]', content(page.title))
    .on('meta[name="description"], meta[property="og:description"], meta[name="twitter:description"]', content(page.description))
    .on('head', {
      element: (el) => {
        const canonicalUrl = canonicalUrlTag(url.origin, page);
        if (canonicalUrl) el.append(canonicalUrl, { html: true });
        if (page.noindex) el.append('<meta name="robots" content="noindex">', { html: true });
        if (page.crumbs) {
          el.append(`<script type="application/ld+json">${breadcrumbJson(url.origin, page.crumbs)}</script>`, { html: true });
        }
        if (url.pathname === '/') {
          const schema = JSON.stringify({ '@context': 'https://schema.org', '@type': 'WebSite', name: 'LLM Atlas', url: url.origin }).replace(/</g, '\\u003c');
          el.append(`<script type="application/ld+json">${schema}</script>`, { html: true });
        }
        if (url.pathname.replace(/\/$/, '') === '/models') {
          const schema = JSON.stringify({ '@context': 'https://schema.org', '@type': 'Dataset', name: 'LLM Atlas Model Registry', description: 'A registry of language models with source, tier, task and available metadata.', url: url.origin + '/models', distribution: ['/registry.json', '/data.json'].map((path) => ({ '@type': 'DataDownload', encodingFormat: 'application/json', contentUrl: url.origin + path })) }).replace(/</g, '\\u003c');
          el.append(`<script type="application/ld+json">${schema}</script>`, { html: true });
        }
      }
    })
    .on('#root', { element: (el) => { if (body) el.setInnerContent(`<div class="container section served">${body}</div>`, { html: true }); } })
    .transform(shell);

  // The shell's validators do not cover the injected data.
  const headers = new Headers(html.headers);
  headers.delete('ETag');
  headers.delete('Last-Modified');
  return new Response(html.body, { status: page.status, headers });
}

// Each deploy starts new isolates, so this never outlives its data.json.
let cached = null;

export async function loadCatalog(env, url) {
  if (cached) {
    if (cached.measurements == null) cached.measurements = await loadJson(env, url, '/measurements.json');
    return cached;
  }
  try {
    const [resp, measurements] = await Promise.all([
      env.ASSETS.fetch(new URL('/data.json', url)),
      loadJson(env, url, '/measurements.json')
    ]);
    if (resp.ok) cached = { ...buildCatalog(await resp.json()), measurements };
  } catch (err) {
    console.error('data.json could not be read', err);
  }
  return cached;
}

async function loadJson(env, url, path) {
  try {
    const response = await env.ASSETS.fetch(new URL(path, url));
    return response.ok ? await response.json() : null;
  } catch {
    return null;
  }
}

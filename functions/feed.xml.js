import { buildCatalog } from '../src/lib/catalog';
import { fmtPrice } from '../src/lib/format';
import { priceEvents } from '../src/lib/measurements';

export async function onRequest({ request, env }) {

  try {
    const [dataResp, extraResp] = await Promise.all(['/data.json', '/measurements.json'].map((path) => env.ASSETS.fetch(new URL(path, request.url))));
    if (!dataResp.ok) throw new Error(`data.json returned HTTP ${dataResp.status}`);
    const catalog = buildCatalog(await dataResp.json());
    const only = new URL(request.url).searchParams.get('company');
    const companies = catalog.companies.filter((c) => !only || c.key === only);
    if (!companies.length) return new Response('Unknown company', { status: 404 });

    const siteUrl = new URL('/', request.url).toString().replace(/\/$/, '');
    const now = new Date().toUTCString();

    let items = [];
    companies.forEach(c => {
      c.models.forEach(m => {
        if (m._added_at) {
          items.push({
            title: `New Model Discovered: ${m.name} (${c.name})`,
            link: `${siteUrl}/model/${encodeURIComponent(m.id)}`,
            pubDate: new Date(m._added_at).toUTCString(),
            description: `Auto-catalogued model: ${m.name}. Family: ${m.family}. Disclosure: ${m.architecture_specs?.disclosure || 'unknown'}.`
          });
        }
      });
    });

    const models = catalog.allModels.filter((m) => !only || m.companyKey === only);
    const byDay = {};
    for (const event of priceEvents(models, extraResp.ok ? await extraResp.json() : null).events) (byDay[event.date] ||= []).push(event);
    for (const [day, events] of Object.entries(byDay)) {
      const price = ([input, output]) => `${fmtPrice(input)} in, ${fmtPrice(output)} out`;
      items.push({
        title: `${events.length} price change${events.length === 1 ? '' : 's'}${only ? ` (${companies[0].name})` : ''}`,
        link: `${siteUrl}/llm-price-changes`,
        guid: `price-changes-${only || 'all'}-${day}`,
        pubDate: new Date(day).toUTCString(),
        description: events.map((e) => `${e.model.name}: ${price(e.before)} to ${price(e.after)} per 1M tokens`).join('; ') + '.'
      });
    }

    items.sort((a, b) => new Date(b.pubDate) - new Date(a.pubDate));
    items = items.slice(0, 30);

    const rssXml = `<?xml version="1.0" encoding="UTF-8" ?>
<rss version="2.0">
<channel>
  <title>LLM Atlas: new models and price changes${only ? ` — ${escapeXml(companies[0].name)}` : ''}</title>
  <link>${siteUrl}</link>
  <description>New language models and API price changes, checked weekly.</description>
  <lastBuildDate>${now}</lastBuildDate>
  ${items.map(item => `
  <item>
    <title>${escapeXml(item.title)}</title>
    <link>${item.link}</link>
    <guid isPermaLink="${item.guid ? 'false' : 'true'}">${escapeXml(item.guid || item.link)}</guid>
    <pubDate>${item.pubDate}</pubDate>
    <description>${escapeXml(item.description)}</description>
  </item>`).join('')}
</channel>
</rss>`;

    return new Response(rssXml, {
      headers: {
        'Content-Type': 'application/rss+xml; charset=utf-8',
        'Cache-Control': 'public, max-age=3600'
      }
    });
  } catch (err) {
    return new Response(`<error>${escapeXml(err.message)}</error>`, { status: 500, headers: { 'Content-Type': 'application/xml; charset=utf-8' } });
  }
}

function escapeXml(unsafe) {
  return unsafe.replace(/[<>&'"]/g, c => {
    switch (c) {
      case '<': return '&lt;';
      case '>': return '&gt;';
      case '&': return '&amp;';
      case '\'': return '&apos;';
      case '"': return '&quot;';
      default: return c;
    }
  });
}

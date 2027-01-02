import { blendedCost, pickHeadlineBenchmark } from '../../../src/lib/format';
import { huggingFaceFilesUrl } from '../../../src/lib/huggingFace';

export async function onRequest(context) {
  const { request, env } = context;
  const url = new URL(request.url);

  const familyFilter = url.searchParams.get('family');
  const companyFilter = url.searchParams.get('company');
  const disclosureFilter = url.searchParams.get('disclosure');

  const id = url.searchParams.get('id')?.toLowerCase();
  const query = url.searchParams.get('q')?.trim().toLowerCase();
  const sort = url.searchParams.get('sort');
  const offset = Math.max(0, parseInt(url.searchParams.get('offset'), 10) || 0);
  const limit = Math.max(0, parseInt(url.searchParams.get('limit'), 10) || 0);

  try {
    const resp = await env.ASSETS.fetch(new URL('/data.json', request.url));
    if (!resp.ok) throw new Error(`data.json returned HTTP ${resp.status}`);
    const data = await resp.json();

    let models = [];
    Object.entries(data.companies || {}).forEach(([cKey, cVal]) => {
      (cVal.models || []).forEach(m => {
        models.push({
          id: m.id,
          name: m.name,
          aliases: m.aliases || [],
          company: cVal.name || cKey,
          family: m.family,
          disclosure: m.disclosure,
          confidence: m.confidence || 'undisclosed',
          hugging_face_repo: m.hugging_face_repo || null,
          download_url: m.hugging_face_repo ? huggingFaceFilesUrl(m.hugging_face_repo) : null,
          architecture_specs: m.architecture_specs,
          benchmarks: m.benchmarks,
          pricing: m.pricing
        });
      });
    });

    if (familyFilter) {
      models = models.filter(m => m.family && m.family.toLowerCase() === familyFilter.toLowerCase());
    }
    if (companyFilter) {
      models = models.filter(m => m.company && m.company.toLowerCase() === companyFilter.toLowerCase());
    }
    if (disclosureFilter) {
      models = models.filter(m => m.disclosure && m.disclosure.toLowerCase() === disclosureFilter.toLowerCase());
    }

    if (id) {
      models = models.filter(m => [m.id, ...m.aliases].some(a => a.toLowerCase() === id));
    }
    if (query) {
      models = models.filter(m => [m.name, m.company, ...m.aliases].some(s => s.toLowerCase().includes(query)));
    }
    if (sort === 'score') {
      const score = m => pickHeadlineBenchmark(m.benchmarks) ?? 0;
      models.sort((a, b) => score(b) - score(a));
    } else if (sort === 'price') {
      const cost = m => blendedCost(m) ?? Number.MAX_VALUE;
      models.sort((a, b) => cost(a) - cost(b));
    }
    const total = models.length;
    models = models.slice(offset, limit ? offset + limit : undefined);

    return new Response(JSON.stringify({
      version: "v1",
      total,
      count: models.length,
      last_updated: data.last_updated,
      models: models
    }, null, 2), {
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Access-Control-Allow-Origin': '*',
        'Cache-Control': 'public, max-age=3600'
      }
    });
  } catch (err) {
    return new Response(JSON.stringify({ error: err.message }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' }
    });
  }
}

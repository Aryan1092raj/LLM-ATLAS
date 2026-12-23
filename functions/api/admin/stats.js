/**
 * Visitor numbers for /admin, read from Cloudflare Web Analytics.
 * Needs three secrets on the Pages project: ADMIN_PASSWORD, CF_ACCOUNT_ID, CF_API_TOKEN.
 */
const MIN_PASSWORD = 16;
const RANGES = [1, 7, 30];
const GROUPS = {
  byDay: 'date',
  pages: 'requestPath',
  referrers: 'refererHost',
  countries: 'countryName',
  devices: 'deviceType'
};

export async function onRequestGet({ request, env }) {
  if (!env.ADMIN_PASSWORD || !env.CF_ACCOUNT_ID || !env.CF_API_TOKEN) {
    return json(503, { error: 'Analytics is not set up: add ADMIN_PASSWORD, CF_ACCOUNT_ID and CF_API_TOKEN.' });
  }
  // Nothing limits the number of guesses, so a short password is refused outright.
  if (env.ADMIN_PASSWORD.length < MIN_PASSWORD) {
    return json(503, { error: `ADMIN_PASSWORD must have at least ${MIN_PASSWORD} characters.` });
  }
  const given = (request.headers.get('Authorization') || '').replace(/^Bearer /, '');
  if ((await digest(given)) !== (await digest(env.ADMIN_PASSWORD))) return json(401, { error: 'Wrong password.' });

  const url = new URL(request.url);
  const days = Number(url.searchParams.get('days') || 7);
  if (!RANGES.includes(days)) return json(400, { error: `days must be one of ${RANGES.join(', ')}` });

  const until = new Date();
  const since = new Date(until - days * 86400000);
  try {
    const resp = await fetch('https://api.cloudflare.com/client/v4/graphql', {
      method: 'POST',
      headers: { Authorization: `Bearer ${env.CF_API_TOKEN}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        query: QUERY,
        variables: {
          account: env.CF_ACCOUNT_ID,
          host: url.hostname,
          since: since.toISOString(),
          until: until.toISOString()
        }
      })
    });
    const body = await resp.json();
    const account = body.data?.viewer?.accounts?.[0];
    if (!account) {
      console.error('Cloudflare analytics query failed', resp.status, JSON.stringify(body.errors));
      return json(502, { error: `Cloudflare refused the query: ${body.errors?.[0]?.message || `HTTP ${resp.status}`}` });
    }
    const row = (g) => ({ views: g.count, visits: g.sum.visits });
    const result = { days, total: account.total[0] ? row(account.total[0]) : { views: 0, visits: 0 } };
    for (const [name, dimension] of Object.entries(GROUPS)) {
      result[name] = account[name].map((g) => ({ label: g.dimensions[dimension], ...row(g) }));
    }
    return json(200, result);
  } catch (err) {
    console.error('Cloudflare analytics request failed', err);
    return json(502, { error: 'Cloudflare analytics could not be reached.' });
  }
}

const FILTER = 'filter: { requestHost: $host, datetime_geq: $since, datetime_leq: $until }';
const QUERY = `query ($account: string!, $host: string!, $since: Time!, $until: Time!) {
  viewer {
    accounts(filter: { accountTag: $account }) {
      total: rumPageloadEventsAdaptiveGroups(limit: 1, ${FILTER}) { count sum { visits } }
      ${Object.entries(GROUPS)
        .map(
          ([name, dimension]) =>
            `${name}: rumPageloadEventsAdaptiveGroups(limit: ${name === 'byDay' ? 31 : 15}, ${FILTER}, orderBy: [${
              name === 'byDay' ? 'date_ASC' : 'count_DESC'
            }]) { count sum { visits } dimensions { ${dimension} } }`
        )
        .join('\n      ')}
    }
  }
}`;

// Comparing digests keeps the timing independent of how much of the password matches.
async function digest(text) {
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return Array.from(new Uint8Array(hash), (b) => b.toString(16).padStart(2, '0')).join('');
}

function json(status, body) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' }
  });
}

import { loadCatalog } from '../../functions/[[path]]';

test('a failed measurements request is retried on a later catalog load', async () => {
  let measurementsRequests = 0;
  const env = {
    ASSETS: {
      fetch: jest.fn(async (url) => {
        if (new URL(url).pathname === '/data.json') {
          return { ok: true, json: async () => ({ companies: {} }) };
        }
        measurementsRequests += 1;
        if (measurementsRequests === 1) return { ok: false };
        return { ok: true, json: async () => ({ marker: 'retried' }) };
      })
    }
  };

  const first = await loadCatalog(env, new URL('https://example.test/'));
  expect(first.measurements).toBeNull();
  const second = await loadCatalog(env, new URL('https://example.test/'));
  expect(second.measurements).toEqual({ marker: 'retried' });
  expect(measurementsRequests).toBe(2);
});

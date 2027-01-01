import { renderHook, waitFor } from '@testing-library/react';
import { useLiveData } from './useLiveData';

test('keeps stored prices when the live price request fails', async () => {
  const originalFetch = global.fetch;
  const originalVisibility = document.visibilityState;
  Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'visible' });
  global.fetch = jest.fn((url) => {
    if (String(url).endsWith('/data.json')) {
      return Promise.resolve({ ok: true, json: async () => ({ companies: { acme: { models: [{ id: 'acme/one', pricing: [{ provider: 'openrouter', input_price_per_m: 1, output_price_per_m: 2 }] }] } } }) });
    }
    return Promise.reject(new Error('offline'));
  });

  try {
    const { result } = renderHook(() => useLiveData());
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.data.companies.acme.models[0].pricing[0]).toMatchObject({ input_price_per_m: 1, output_price_per_m: 2 });
    expect(result.current.data.live_prices_fetched_at).toBeUndefined();
  } finally {
    global.fetch = originalFetch;
    Object.defineProperty(document, 'visibilityState', { configurable: true, value: originalVisibility });
  }
});

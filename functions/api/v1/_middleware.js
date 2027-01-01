// Any website may call the public API, and read its error responses too.
export async function onRequest({ request, next }) {
  if (request.method === 'OPTIONS') {
    return new Response(null, {
      status: 204,
      headers: {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'GET, HEAD, OPTIONS',
        'Access-Control-Allow-Headers': '*',
        'Access-Control-Max-Age': '86400'
      }
    });
  }
  const upstream = await next();
  const response = new Response(upstream.body, upstream);
  response.headers.set('Access-Control-Allow-Origin', '*');
  return response;
}

// Google Search Console ownership file. A static .html file would be redirected to a URL without the extension.
export function onRequest() {
  return new Response('google-site-verification: googlecec716dfa182bf4c.html', {
    headers: { 'Content-Type': 'text/html; charset=utf-8' }
  });
}

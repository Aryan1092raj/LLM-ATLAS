// Google Search Console ownership file. A static .html file would be redirected to a URL without the extension.
export function onRequest() {
  return new Response('google-site-verification: googleceac685f39d79459.html', {
    headers: { 'Content-Type': 'text/html; charset=utf-8' }
  });
}

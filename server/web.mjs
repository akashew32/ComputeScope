import { readFile } from 'node:fs/promises';

const assets = new Map([
  ['/', ['index.html', 'text/html; charset=utf-8']],
  ['/index.html', ['index.html', 'text/html; charset=utf-8']],
  ['/app.js', ['app.js', 'text/javascript; charset=utf-8']],
  ['/styles.css', ['styles.css', 'text/css; charset=utf-8']],
]);

// A fixed allowlist keeps .env, SQL, and source directories outside the web root.
export async function serveWeb(request, response, pathname) {
  const asset = assets.get(pathname);
  if (!asset) return false;
  if (!['GET', 'HEAD'].includes(request.method)) {
    response.writeHead(405, { Allow: 'GET, HEAD', 'Content-Type': 'text/plain; charset=utf-8' });
    response.end('Use GET or HEAD.');
    return true;
  }
  try {
    const bytes = await readFile(new URL('../web/' + asset[0], import.meta.url));
    response.writeHead(200, {
      'Content-Type': asset[1], 'Content-Length': bytes.length, 'Cache-Control': 'no-cache',
      'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'strict-origin-when-cross-origin',
      'Content-Security-Policy': "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'",
    });
    response.end(request.method === 'HEAD' ? undefined : bytes);
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
    response.writeHead(503, { 'Content-Type': 'text/plain; charset=utf-8' });
    response.end('The web interface files are missing. Restore the web directory from the project.');
  }
  return true;
}

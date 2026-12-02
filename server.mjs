import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const publicFiles = new Map([
  ['/', ['index.html', 'text/html; charset=utf-8']],
  ['/index.html', ['index.html', 'text/html; charset=utf-8']],
  ['/styles.css', ['styles.css', 'text/css; charset=utf-8']],
  ['/app.js', ['app.js', 'text/javascript; charset=utf-8']],
  ['/model.js', ['model.js', 'text/javascript; charset=utf-8']],
  ['/favicon.svg', ['favicon.svg', 'image/svg+xml']],
  ['/assets/fonts/dm-sans-latin.woff2', ['assets/fonts/dm-sans-latin.woff2', 'font/woff2']],
  ['/assets/fonts/OFL.txt', ['assets/fonts/OFL.txt', 'text/plain; charset=utf-8']]
]);
const port = Number(process.env.PORT || 5173);
const server = createServer(async (request, response) => {
  const pathname = new URL(request.url, 'http://localhost').pathname;
  const asset = publicFiles.get(pathname);
  if (!asset || !['GET', 'HEAD'].includes(request.method)) {
    response.writeHead(404, { 'Content-Type': 'text/plain' });
    response.end('Not found');
    return;
  }
  try {
    const body = await readFile(fileURLToPath(new URL(asset[0], import.meta.url)));
    response.writeHead(200, { 'Content-Type': asset[1], 'Cache-Control': 'no-cache', 'X-Content-Type-Options': 'nosniff' });
    response.end(request.method === 'HEAD' ? undefined : body);
  } catch {
    response.writeHead(500, { 'Content-Type': 'text/plain' });
    response.end('Could not read this page.');
  }
});
server.listen(port, '127.0.0.1', () => console.log('Course tracker ready at http://localhost:' + port));

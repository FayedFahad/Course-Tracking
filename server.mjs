import './build.mjs';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';

const port = Number(process.env.PORT || 5173);
const hosts = new Set([`localhost:${port}`, `127.0.0.1:${port}`]);
const types = {
  html: 'text/html; charset=utf-8',
  css: 'text/css; charset=utf-8',
  js: 'text/javascript; charset=utf-8',
  svg: 'image/svg+xml',
  woff2: 'font/woff2',
  txt: 'text/plain; charset=utf-8',
};
const publicFiles = new Set([
  'index.html',
  'styles.css',
  'theme.js',
  'app.js',
  'favicon.svg',
  'fonts/public-sans.woff2',
  'fonts/space-grotesk.woff2',
  'fonts/public-sans-LICENSE.txt',
  'fonts/space-grotesk-LICENSE.txt',
]);
createServer(async (request, response) => {
  const host = request.headers.host;
  if (!hosts.has(host) || !['GET', 'HEAD'].includes(request.method)) {
    response.writeHead(404).end();
    return;
  }
  const path = new URL(request.url, 'http://localhost').pathname;
  const localPackage =
    path === '/local-records.json' &&
    request.headers['x-course-preview'] === '1' &&
    (!request.headers.origin || request.headers.origin === 'http://' + host);
  const file = path === '/' ? 'index.html' : path.slice(1);
  if (!localPackage && !publicFiles.has(file)) {
    response.writeHead(404).end();
    return;
  }
  const source = new URL(
    localPackage ? './.private/course-ledger-records.json' : './dist/' + file,
    import.meta.url
  );
  try {
    const body = await readFile(source);
    response.writeHead(200, {
      'Content-Type': localPackage ? 'application/json' : types[file.split('.').at(-1)],
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      'Cross-Origin-Resource-Policy': 'same-origin',
    });
    response.end(request.method === 'HEAD' ? undefined : body);
  } catch (error) {
    response.writeHead(error.code === 'ENOENT' ? 404 : 500).end();
  }
}).listen(port, '127.0.0.1', () => console.log('Course Ledger at http://localhost:' + port));

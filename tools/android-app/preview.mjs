// The stand-alone app in a desktop browser: a static server on 127.0.0.1 that serves the export with the path rule
// of the Android app (lib/resolve.mjs). The preview and its tests run on the exact files that go into the APK.
//
//   node preview.mjs [port] [dir]      port 0 (the default): any free port; dir: ./export by default
//
// The web variant of the export (web/export, made by "npm run export:web", doc/18-hosting-on-github-pages.md) is
// served the way a file host serves it instead: under its base path (http://localhost:<port>/WhereTo/), with the
// redirections to the addresses that end with a slash and the site's 404.html. The export says which it is
// (basePath in app-data/meta.json).
//
// Open it as http://localhost:<port>/, not http://127.0.0.1:<port>/: whereto.js accepts geolocation without HTTPS
// on the host "localhost" only. The address is printed on start (e2e/tests/standalone.spec.js reads it).
import { createReadStream, existsSync, readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { dirname, join, resolve as absolute } from 'node:path';
import { fileURLToPath } from 'node:url';
import { resolve, resolveHosted } from './lib/resolve.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const port = Number(process.argv[2] ?? 0);
const root = absolute(process.argv[3] ?? join(here, 'export'));

if (!Number.isInteger(port) || port < 0 || port > 65535) {
  console.error(`Not a port: ${process.argv[2]}`);
  process.exit(2);
}
if (!existsSync(join(root, 'index.html'))) {
  console.error(`No export in ${root}: run "npm run export" first.`);
  process.exit(1);
}

// null: the export of the Android app; a string: the base path of the web variant ("" at the root of a host)
let basePath = null;
try {
  basePath = JSON.parse(readFileSync(join(root, 'app-data', 'meta.json'), 'utf8')).basePath ?? null;
} catch {
  // An export without its summary: served as the app's
}

const server = createServer((request, response) => {
  // The app has no server: only GET means anything (HEAD for the curious)
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    response.writeHead(405, { Allow: 'GET, HEAD' }).end();
    return;
  }
  const answer = basePath === null ? resolve(root, request.url) : resolveHosted(root, basePath, request.url);
  if (answer.status === 301) {
    response.writeHead(301, { Location: answer.location, 'Cache-Control': 'no-store' }).end();
    return;
  }
  if (answer.file === undefined) {
    // A real 404 with an empty body, as the Android handler answers
    response.writeHead(404, { 'Content-Type': 'text/plain', 'Cache-Control': 'no-store' }).end();
    return;
  }
  // no-store: a new export is seen on the next load, never an old copy. 404 with a body: the site's 404.html
  response.writeHead(answer.status, { 'Content-Type': answer.type, 'Cache-Control': 'no-store' });
  if (request.method === 'HEAD') {
    response.end();
    return;
  }
  createReadStream(answer.file).pipe(response);
});

server.listen(port, '127.0.0.1', () => {
  console.log(`WhereTo preview of ${root}: http://localhost:${server.address().port}${basePath ?? ''}/`);
});

// Stop cleanly when the tests or Ctrl+C end it
for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => {
    server.close(() => process.exit(0));
    // The browser keeps its connections open: close them, or close() would wait for them
    server.closeAllConnections();
  });
}

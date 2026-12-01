// The path rule of the app (lib/resolve.mjs), on a small export made here
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { mimeType, resolve } from '../lib/resolve.mjs';

let root;

before(() => {
  root = mkdtempSync(join(tmpdir(), 'whereto-resolve-'));
  for (const [file, content] of Object.entries({
    'index.html': 'home',
    'ja/index.html': 'home ja',
    'ja/restaurants/index.html': 'restaurants ja',
    'restaurants/details/12/index.html': 'details 12',
    'css/style.css': 'body{}',
    'icons/tags.svg': '<svg/>',
    'fonts/open-sans.woff2': 'font',
    'app-data/meta.json': '{}',
    'favicon.ico': 'ico',
  })) {
    mkdirSync(join(root, file, '..'), { recursive: true });
    writeFileSync(join(root, file), content);
  }
});

after(() => rmSync(root, { recursive: true, force: true }));

test('a folder is served by its index.html, with or without the leading slash', () => {
  assert.deepEqual(resolve(root, '/'), { status: 200, file: join(root, 'index.html'), type: 'text/html; charset=utf-8' });
  assert.equal(resolve(root, '').file, join(root, 'index.html'));
  assert.equal(resolve(root, '/ja').file, join(root, 'ja', 'index.html'));
  assert.equal(resolve(root, '/ja/').file, join(root, 'ja', 'index.html'));
  assert.equal(resolve(root, 'ja/restaurants').file, join(root, 'ja', 'restaurants', 'index.html'));
  assert.equal(resolve(root, '/restaurants/details/12').file, join(root, 'restaurants', 'details', '12', 'index.html'));
});

test('a file is served as itself, the query string dropped', () => {
  assert.deepEqual(resolve(root, '/css/style.css?v=1'), { status: 200, file: join(root, 'css', 'style.css'), type: 'text/css; charset=utf-8' });
  assert.equal(resolve(root, '/icons/tags.svg?v=2#ramen').type, 'image/svg+xml');
  assert.equal(resolve(root, '/restaurants/details/12?place=3').status, 200);
  assert.equal(resolve(root, '/app-data/meta.json').type, 'application/json');
});

test('anything else is a 404, never a fall-through', () => {
  assert.deepEqual(resolve(root, '/restaurants/details/999'), { status: 404 });
  assert.deepEqual(resolve(root, '/restaurants/results?orderBy=ratings'), { status: 404 });
  assert.deepEqual(resolve(root, '/sw.js'), { status: 404 });
  assert.deepEqual(resolve(root, '/css'), { status: 404 }, 'a folder without index.html');
});

test('the way out of the export is refused', () => {
  for (const path of ['/../package.json', '/css/../../export.mjs', '/%2e%2e/package.json', '/css/..%2F..%2Fexport.mjs', '..', '/a\\..\\b', '/%E0%A4%A']) {
    assert.deepEqual(resolve(root, path), { status: 404 }, path);
  }
  // A ".." that would stay inside is refused too: the rule is simple, the pages never need it
  assert.deepEqual(resolve(root, '/ja/../index.html'), { status: 404 });
});

test('the content types of the files of the export', () => {
  assert.equal(mimeType('a.woff2'), 'font/woff2');
  assert.equal(mimeType('a.ico'), 'image/x-icon');
  assert.equal(mimeType('a.png'), 'image/png');
  assert.equal(mimeType('a.js'), 'text/javascript; charset=utf-8');
  assert.equal(mimeType('A.SVG'), 'image/svg+xml');
  assert.equal(mimeType('a.unknown'), 'application/octet-stream');
});

test('resolveHosted: the web variant, as a file host serves it under a base path', async () => {
  const { resolveHosted } = await import('../lib/resolve.mjs');
  const root = mkdtempSync(join(tmpdir(), 'whereto-hosted-'));
  try {
    mkdirSync(join(root, 'ja', 'restaurants'), { recursive: true });
    mkdirSync(join(root, 'css'));
    mkdirSync(join(root, 'empty'));
    writeFileSync(join(root, 'index.html'), 'home');
    writeFileSync(join(root, '404.html'), 'missing');
    writeFileSync(join(root, 'ja', 'restaurants', 'index.html'), 'ja');
    writeFileSync(join(root, 'css', 'style.css'), 'css');
    const missing = { status: 404, file: join(root, '404.html'), type: 'text/html; charset=utf-8' };

    // The site is under its base path only
    assert.deepEqual(resolveHosted(root, '/WhereTo', '/'), { status: 404 });
    assert.deepEqual(resolveHosted(root, '/WhereTo', '/ja/restaurants/'), { status: 404 });
    assert.deepEqual(resolveHosted(root, '/WhereTo', '/WhereToGo/'), { status: 404 });
    assert.deepEqual(resolveHosted(root, '/WhereTo', '/WhereTo'), { status: 301, location: '/WhereTo/' });
    assert.equal(resolveHosted(root, '/WhereTo', '/WhereTo/').file, join(root, 'index.html'));
    // A page is at the address that ends with a slash; the other one redirects there, the query string kept
    assert.equal(resolveHosted(root, '/WhereTo', '/WhereTo/ja/restaurants/?tags=ramen').file, join(root, 'ja', 'restaurants', 'index.html'));
    assert.deepEqual(resolveHosted(root, '/WhereTo', '/WhereTo/ja/restaurants?tags=ramen'), { status: 301, location: '/WhereTo/ja/restaurants/?tags=ramen' });
    // A file, with its query string
    assert.deepEqual(resolveHosted(root, '/WhereTo', '/WhereTo/css/style.css?v=1'), { status: 200, file: join(root, 'css', 'style.css'), type: 'text/css; charset=utf-8' });
    // Unknown, a folder without a page, a way out of the export: the site's own page, as a 404
    assert.deepEqual(resolveHosted(root, '/WhereTo', '/WhereTo/ja/restaurants/details/999/'), missing);
    assert.deepEqual(resolveHosted(root, '/WhereTo', '/WhereTo/empty/'), missing);
    assert.deepEqual(resolveHosted(root, '/WhereTo', '/WhereTo/../secret'), missing);
    assert.deepEqual(resolveHosted(root, '/WhereTo', '/WhereTo/%2e%2e/secret'), missing);
    // At the root of a host: no base path
    assert.equal(resolveHosted(root, '', '/').file, join(root, 'index.html'));
    assert.deepEqual(resolveHosted(root, '', '/ja/restaurants'), { status: 301, location: '/ja/restaurants/' });
    // An export without a 404.html: a bare 404
    rmSync(join(root, '404.html'));
    assert.deepEqual(resolveHosted(root, '/WhereTo', '/WhereTo/nothing'), { status: 404 });
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

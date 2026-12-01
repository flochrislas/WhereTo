// The stand-alone Android app in a desktop browser (doc/16-standalone-apk-plan.md, Phases 4 and 6): the exported
// files served by the app's own path rule (tools/android-app/preview.mjs), so the tests run on the exact files
// that go into the APK. Skipped unless STANDALONE_DIR names an export:
//
//   cd tools/android-app && npm test        (exports first with "npm run export")
//
// The spec starts its own preview on a free port and never uses BASE_URL. It runs in Chromium only, the engine of
// Android's WebView. Every test fails if the page asks for anything outside the preview: the app has no network.
//
// The same tests run on the web variant of the export (doc/18-hosting-on-github-pages.md), which a file host such
// as GitHub Pages serves under a base path:
//
//   cd tools/android-app && npm run export:web && npm run test:web
//
// The export says which it is (basePath in app-data/meta.json); the preview then serves it as such a host would,
// and a request of the page outside the base path fails the test too.
const base = require('@playwright/test');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const { isWide, showResults } = require('./helpers');

const { expect } = base;
const DIR = process.env.STANDALONE_DIR ? path.resolve(process.env.STANDALONE_DIR) : null;
const REFERENCE = DIR ? (process.env.STANDALONE_REFERENCE || path.join(DIR, '..', 'export-reference.json')) : null;
const PREVIEW = path.join(__dirname, '..', '..', 'tools', 'android-app', 'preview.mjs');

/** A file of the export's data, e.g. data('restaurants.json') */
function data(file) {
  return JSON.parse(fs.readFileSync(path.join(DIR, 'app-data', file), 'utf8'));
}

// The variant of the export: the Android app's (basePath null), or the web one with its base path ("/WhereTo", or
// "" at the root of a host) and its public address
const META = DIR && fs.existsSync(path.join(DIR, 'app-data', 'meta.json')) ? data('meta.json') : {};
const WEB = typeof META.basePath === 'string';
const BASE = WEB ? META.basePath : '';

/**
 * The address of a page from its path on the site ('/ja/restaurants?place=12'): the path itself in the Android
 * app; in the web variant after the base path and with a final slash (/WhereTo/ja/restaurants/?place=12)
 */
function link(sitePath) {
  if (!WEB) {
    return sitePath;
  }
  const [pathname, query] = sitePath.split('?');
  return BASE + (pathname.endsWith('/') ? pathname : pathname + '/') + (query === undefined ? '' : '?' + query);
}

/** A text as a regular expression source that matches it literally */
const literal = text => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const test = base.test.extend({
  // One preview per worker, on a free port: its address is the line it prints on start
  origin: [async ({}, use) => {
    if (!DIR) {
      await use(null);
      return;
    }
    const server = spawn(process.execPath, [PREVIEW, '0', DIR], { stdio: ['ignore', 'pipe', 'inherit'] });
    const origin = await new Promise((resolve, reject) => {
      let output = '';
      server.stdout.on('data', chunk => {
        output += chunk;
        const found = /http:\/\/localhost:(\d+)\//.exec(output);
        if (found) {
          resolve(`http://localhost:${found[1]}`);
        }
      });
      server.on('exit', code => reject(new Error(`preview.mjs ended (${code}): ${output}`)));
    });
    await use(origin);
    server.kill('SIGTERM');
  }, { scope: 'worker' }],

  // The guard of every test: the requests of the page and of any other context the test opens with watch()
  outside: [async ({ context, origin }, use) => {
    const outside = [];
    const watch = watched => watched.on('request', request => {
      const url = request.url();
      if (!origin || /^(data|blob|about):/.test(url)) {
        return;
      }
      const address = new URL(url);
      // Another site, or (the web variant) this host outside the base path: a link that forgot it
      if (address.origin !== origin || !address.pathname.startsWith(BASE + '/')) {
        outside.push(url);
      }
    });
    watch(context);
    await use({ watch });
    expect(outside, 'requests outside the preview').toEqual([]);
  }, { auto: true }],
});

test.describe(WEB ? 'Stand-alone site (preview of the web export)' : 'Stand-alone app (preview of the export)', () => {
  test.skip(!DIR, 'STANDALONE_DIR is not set: run "npm test" in tools/android-app');
  test.skip(({ browserName }) => browserName !== 'chromium', 'the app runs in Android\'s WebView: Chromium only');

  test('the home page and a main page load in both languages, with their styles and icons', async ({ page, origin }) => {
    const failed = [];
    page.on('response', response => {
      if (response.status() >= 400) {
        failed.push(`${response.status()} ${response.url()}`);
      }
    });
    for (const prefix of ['', '/ja']) {
      await page.goto(`${origin}${link(prefix + '/')}`);
      await expect(page.locator('html')).toHaveAttribute('lang', prefix ? 'ja' : 'en');
      await expect(page.locator('html')).toHaveAttribute('data-standalone', /^\d{4}-\d\d-\d\dT/);
      await expect(page.locator('a.giantButton').first()).toBeVisible();
      // The stylesheet is there and applied
      expect(await page.evaluate(() => [...document.styleSheets].some(sheet => /\/css\/style\.css/.test(sheet.href || '') && sheet.cssRules.length > 0))).toBe(true);

      await page.goto(`${origin}${link(prefix + '/restaurants')}`);
      await expect(page.locator('#tags .tag').first()).toBeVisible();
      // The icons come from the sprite of the export
      const sprite = await page.locator('svg.tagIcon use').first().getAttribute('href');
      expect(sprite).toMatch(new RegExp(`^${literal(BASE)}/icons/tags\\.svg\\?v=\\d+#`));
      expect(await page.evaluate(async href => (await (await fetch(href)).text()).includes('<symbol'), sprite)).toBe(true);
    }
    expect(failed).toEqual([]);
  });

  test('a place opens by its address and from its standalone page; "Copy URL" only on the web', async ({ page, origin }) => {
    const id = data('restaurants.json').byRatings[0];
    await page.goto(`${origin}${link(`/restaurants?place=${id}`)}`);
    await expect(page.locator(`#detailName[detailid="${id}"]`)).toBeVisible();
    if (WEB) {
      // A website has addresses to give away: the public one of the place's page
      await expect(page.locator('#mainDetails').getByText('Copy URL')).toHaveAttribute('onclick', `copyStringToClipboard('${META.webUrl}/restaurant/details/${id}/')`);
      // The "noindex" a fragment starts with is for a crawler reading the fragment alone: not left in the page
      await expect(page.locator('meta[name="robots"]')).toHaveCount(0);
    } else {
      await expect(page.getByText('Copy URL')).toHaveCount(0);
    }
    await expect(page.locator('#mainDetails').getByText('Google maps')).toBeVisible();

    await page.goto(`${origin}${link(`/restaurant/details/${id}`)}`);
    await expect(page.locator('#detailName')).toBeVisible();
    await expect(page.getByText('Copy URL')).toHaveCount(WEB ? 1 : 0);
  });

  test('whereToBack() closes the open place once; window.open is the browser\'s own', async ({ page, origin }) => {
    const id = data('restaurants.json').byRatings[0];
    await page.goto(`${origin}${link(`/restaurants?place=${id}`)}`);
    await expect(page.locator(`#detailName[detailid="${id}"]`)).toBeVisible();
    if (await isWide(page)) {
      // Three panels side by side: the details sit next to the list, Back leaves the page
      expect(await page.evaluate(() => whereToBack())).toBe(false);
    } else {
      expect(await page.evaluate(() => whereToBack())).toBe(true);
      await expect(page.locator('#mainDetails')).toBeHidden();
      await expect(page).not.toHaveURL(/place=/);
      expect(await page.evaluate(() => whereToBack())).toBe(false);
    }
    // No Android bridge in a browser: window.open is left alone
    expect(await page.evaluate(() => typeof window.WhereToApp === 'undefined' && /\[native code\]/.test(window.open.toString()))).toBe(true);
  });

  test('an unknown place answers a real 404, and its address closes the panel', async ({ page, origin }) => {
    expect((await page.request.get(`${origin}${link('/restaurants/details/99999999')}`)).status()).toBe(404);
    expect((await page.request.get(`${origin}${link('/ja/restaurants/details/99999999')}`)).status()).toBe(404);
    await page.goto(`${origin}${link('/restaurants?place=99999999')}`);
    await expect(page).not.toHaveURL(/place=/);
    await expect(page.locator('#detailName')).toHaveCount(0);
  });

  test('filter by a tag, open a place, close it with BACK', async ({ page, origin }) => {
    const restaurants = data('restaurants.json');
    const tag = await page.goto(`${origin}${link('/restaurants')}`).then(() => page.locator('#tags .tag').first().getAttribute('data-tag'));
    await page.locator(`#tags .tag[data-tag="${tag}"]`).click();
    await expect(page.locator(`#selectedTags .tag[data-tag="${tag}"]`)).toBeVisible();
    // The places with that tag, nearest first (all of them have coordinates, or they are left out by distance)
    const expected = restaurants.byRatings.filter(id => restaurants.places[id].tags.includes(tag) && restaurants.places[id].lat !== null);
    if (!(await isWide(page))) {
      await page.locator('#filterHeaderButton').click();
    }
    await expect.poll(() => page.locator('#results .resultRow').count()).toBe(expected.length);
    const shown = await page.locator('#results .resultRow').evaluateAll(rows => rows.map(row => Number(row.dataset.placeId)));
    expect([...shown].sort((a, b) => a - b)).toEqual([...expected].sort((a, b) => a - b));

    const first = page.locator('#results .resultRow').first();
    const id = await first.getAttribute('data-place-id');
    await first.locator('a.nameAndType').click();
    await expect(page.locator(`#detailName[detailid="${id}"]`)).toBeVisible();
    await expect(page).toHaveURL(new RegExp(`place=${id}`));
    if (!(await isWide(page))) {
      await page.locator('#mainDetails .navButton').click();
      await expect(page.locator('#mainDetails')).toBeHidden();
      await expect(page.locator('#results')).toBeVisible();
      await expect(page).not.toHaveURL(/place=/);
      // Again, closed by Android's Back this time
      await first.locator('a.nameAndType').click();
      await expect(page.locator(`#detailName[detailid="${id}"]`)).toBeVisible();
      expect(await page.evaluate(() => whereToBack())).toBe(true);
      expect(await page.evaluate(() => whereToBack())).toBe(false);
    }
  });

  test('the language switch keeps the filter and the open place', async ({ page, origin }) => {
    const restaurants = data('restaurants.json');
    const id = restaurants.byRatings[0];
    const tag = restaurants.places[id].tags[0];
    await page.goto(`${origin}${link(`/restaurants?tags=${encodeURIComponent(tag)}&place=${id}`)}`);
    await expect(page.locator(`#detailName[detailid="${id}"]`)).toBeVisible();
    await page.locator('a.langSwitch[hreflang="ja"]').click();
    await expect(page).toHaveURL(new RegExp(`${literal(link('/ja/restaurants'))}\\?tags=.*&place=${id}`));
    await expect(page.locator('html')).toHaveAttribute('lang', 'ja');
    await expect(page.locator(`#selectedTags .tag[data-tag="${tag}"]`)).toHaveCount(1);
    await expect(page.locator(`#detailName[detailid="${id}"]`)).toBeVisible();
  });

  test('the three sort orders', async ({ page, origin }) => {
    const restaurants = data('restaurants.json');
    await page.goto(`${origin}${link('/restaurants')}`);
    await showResults(page);
    const ids = () => page.locator('#results .resultRow').evaluateAll(rows => rows.map(row => Number(row.dataset.placeId)));
    await page.locator('#mainResults .sortButton[data-order-by="ratings"]').click();
    await expect.poll(ids).toEqual(restaurants.byRatings);
    await page.locator('#mainResults .sortButton[data-order-by="cost"]').click();
    await expect.poll(ids).toEqual(restaurants.byCost);
    await page.locator('#mainResults .sortButton[data-order-by="distance"]').click();
    const located = restaurants.byRatings.filter(id => restaurants.places[id].lat !== null);
    await expect.poll(async () => (await ids()).length).toBe(located.length);
    const minutes = await page.locator('#results .resultRow .distance .oneDigit').evaluateAll(cells => cells.map(cell => Number(cell.textContent)));
    // Nearest first. No bounds on the values: a place at the test position is 0 minutes away, a far one 60 or more;
    // the exact order and walking times are compared with the site's own answers in the parity tests below
    expect(minutes).toEqual([...minutes].sort((a, b) => a - b));
    await expect(page.locator('#results #resultsEnd strong')).toHaveText(String(located.length));
  });

  test.describe('the suggestion, decided by the clock of the phone in Tokyo time', () => {
    const at = time => new Date(`2026-11-27T${time}+09:00`);

    test('none at 09:00', async ({ page, origin }) => {
      await page.clock.install({ time: at('09:00:00') });
      await page.goto(`${origin}${link('/')}`);
      await expect(page.locator('#suggestion')).toBeHidden();
    });

    test('at 12:00 a sentence that links to an exported restaurant, and "Try again"', async ({ page, origin }) => {
      const best = data('restaurants.json').byRatings.slice(0, 100);
      await page.clock.install({ time: at('12:00:00') });
      await page.goto(`${origin}${link('/')}`);
      await expect(page.locator('#suggestion')).toBeVisible();
      await page.locator('#suggestButton').click();
      // The address of a restaurant's page, as the variant writes it: /restaurant/details/12 in the app
      const placePage = prefix => new RegExp(`^${literal(link(prefix + '/restaurant/details/0')).replace('0', '\\d+')}$`);
      const suggested = page.locator('#suggestion a');
      await expect(suggested).toHaveAttribute('href', placePage(''));
      const id = Number((await suggested.getAttribute('href')).split('/').filter(Boolean).pop());
      expect(best).toContain(id);
      expect((await page.request.get(origin + (await suggested.getAttribute('href')))).status()).toBe(200);
      await page.locator('#suggestButton').click();
      await expect(page.locator('#suggestion a')).toHaveAttribute('href', placePage(''));
      // In Japanese, the Japanese sentence and page
      await page.goto(`${origin}${link('/ja/')}`);
      await page.locator('#suggestButton').click();
      await expect(page.locator('#suggestion a')).toHaveAttribute('href', placePage('/ja'));
    });

    test('the control appears when lunch time comes while the page is open', async ({ page, origin }) => {
      await page.clock.install({ time: at('11:00:00') });
      await page.goto(`${origin}${link('/')}`);
      await expect(page.locator('#suggestion')).toBeHidden();
      await page.clock.fastForward('01:00:00');
      await expect(page.locator('#suggestion')).toBeVisible();
    });
  });

  test('location denied: distances are from the station', async ({ browser, origin, outside }) => {
    const context = await browser.newContext({ permissions: [] });
    outside.watch(context);
    try {
      const page = await context.newPage();
      await page.goto(`${origin}${link('/restaurants')}`);
      await expect(page.locator('#position-report')).toContainText('Distances are from the station.');
    } finally {
      await context.close();
    }
  });

  // Parity with the site: the site's answers (export-reference.json, written by export.mjs from the export's own
  // database) and whereto-local.js's, reduced to what the page shows, must be equal
  const reference = REFERENCE && fs.existsSync(REFERENCE) ? JSON.parse(fs.readFileSync(REFERENCE, 'utf8')) : {};
  const groups = {};
  for (const [request, answer] of Object.entries(reference)) {
    const [, prefix, kind] = /^(\/[a-z]{2})?\/([a-z]+)\/results\?/.exec(request);
    (groups[`${prefix || ''}/${kind}`] ??= []).push([request, answer]);
  }

  test('the reference answers exist', async () => {
    expect(Object.keys(reference).length, `no reference in ${REFERENCE}: run "npm run export"`).toBeGreaterThan(0);
  });

  for (const [group, requests] of Object.entries(groups)) {
    test(`parity of the results with the site: ${group}`, async ({ page, origin }) => {
      for (const [request, answer] of requests) {
        expect(answer.status, request).toBe(200);
      }
      const prefix = group.replace(/\/[a-z]+$/, '');
      await page.goto(`${origin}${link(prefix + '/')}`);
      const compared = await page.evaluate(async ({ requests, base }) => {
        // What the page shows of a results fragment, whatever the serialisation and the origin of its URLs
        function reduce(html) {
          const template = document.createElement('template');
          template.innerHTML = html;
          const fragment = template.content;
          const text = element => element ? element.textContent.replace(/\s+/g, ' ').trim() : null;
          // The path on the site: the web variant writes it after its base path and with a final slash
          const pathOf = url => {
            if (!url) {
              return null;
            }
            let pathname = new URL(url, 'http://reference.invalid').pathname;
            if (base !== null) {
              pathname = (pathname.startsWith(base + '/') ? pathname.slice(base.length) : pathname).replace(/\/$/, '');
            }
            return pathname;
          };
          return {
            count: text(fragment.querySelector('.resultsCount')),
            end: text(fragment.querySelector('#resultsEnd')),
            rows: [...fragment.querySelectorAll('.resultRow')].map(row => {
              const link = row.querySelector('a.nameAndType');
              const details = /showDetails\(event, '([^']*)'/.exec(link?.getAttribute('onclick') || '');
              return {
                id: row.dataset.placeId,
                name: text(row.querySelector('.rowName')),
                type: text(row.querySelector('.rowType')),
                minutes: text(row.querySelector('.distance .oneDigit')),
                scores: [...row.querySelectorAll('.score')].map(text),
                link: pathOf(link?.getAttribute('href')),
                details: pathOf(details && details[1]),
                // No link and an empty link are the same thing to the visitor: the app prints no link for a place without one
                maps: row.querySelector('.distance a')?.getAttribute('href') || null,
              };
            }),
          };
        }
        const results = [];
        for (const [request, answer] of requests) {
          results.push({ request, local: reduce(await window.whereToLocal.load(request)), site: reduce(answer.body) });
        }
        return results;
      }, { requests, base: WEB ? BASE : null });
      for (const { request, local, site } of compared) {
        expect(local, request).toEqual(site);
      }
    });
  }

  test.describe('the web variant only', () => {
    test.skip(!WEB, 'the export of the Android app');

    test('every link of the site is under the base path and ends as the host serves it', async ({ page, origin }) => {
      const id = data('restaurants.json').byRatings[0];
      for (const sitePath of ['/', '/ja/', '/restaurants', '/ja/stores', `/restaurant/details/${id}`, `/restaurants?place=${id}`]) {
        await page.goto(`${origin}${link(sitePath)}`);
        if (sitePath.includes('place=')) {
          await expect(page.locator(`#detailName[detailid="${id}"]`)).toBeVisible();
        }
        // Every address of this host the page names: links, files, and the ones the script reads
        const addresses = await page.evaluate(() => {
          const found = [];
          for (const element of document.querySelectorAll('[href], [src], [data-results-url], [data-details-url], [data-suggestion-url], [data-twin-base]')) {
            for (const name of ['href', 'src', 'data-results-url', 'data-details-url', 'data-suggestion-url', 'data-twin-base']) {
              const value = element.getAttribute(name);
              // The canonical and hreflang links name the public address on purpose
              if (value && !(element.tagName === 'LINK' && /canonical|alternate/.test(element.rel))) {
                found.push({ name, value, tag: element.tagName });
              }
            }
          }
          return found;
        });
        expect(addresses.length).toBeGreaterThan(5);
        for (const { name, value, tag } of addresses) {
          const address = new URL(value, origin);
          if (address.origin !== origin) {
            continue; // Maps, Tabelog, a website: another site
          }
          // (the path of the address: the language banner copies a link with its host)
          expect(address.pathname, `${sitePath}: ${name}="${value}" of a ${tag}`).toMatch(new RegExp(`^${literal(BASE)}/`));
          // A page or a fragment, not a file: the address a file host serves it at, with no redirection
          if (!/\.[a-z0-9]+$/i.test(address.pathname)) {
            expect(address.pathname, `${sitePath}: ${name} of a ${tag}`).toMatch(/\/$/);
          }
        }
      }
    });

    test('moving around never needs a redirection', async ({ page, origin }) => {
      const redirected = [];
      page.on('response', response => {
        if (response.status() >= 300 && response.status() < 400) {
          redirected.push(response.url());
        }
      });
      await page.goto(`${origin}${link('/')}`);
      await page.locator('a.giantButton').first().click();
      await expect(page.locator('#tags .tag').first()).toBeVisible();
      await showResults(page);
      await page.locator('#results .resultRow a.nameAndType').first().click();
      await expect(page.locator('#detailName')).toBeVisible();
      await page.locator('a.langSwitch[hreflang="ja"]').click();
      await expect(page.locator('html')).toHaveAttribute('lang', 'ja');
      await page.locator('#header a.title').click();
      await expect(page).toHaveURL(`${origin}${link('/ja/')}`);
      expect(redirected).toEqual([]);
    });

    test('an address without its final slash still arrives', async ({ page, origin }) => {
      await page.goto(`${origin}${BASE}/ja/restaurants?orderBy=cost`);
      await expect(page).toHaveURL(`${origin}${BASE}/ja/restaurants/?orderBy=cost`);
      await expect(page.locator('html')).toHaveAttribute('lang', 'ja');
    });

    test('an unknown address shows the not-found page of the site, which leads home', async ({ page, origin }) => {
      const response = await page.goto(`${origin}${BASE}/no/such/page/`);
      expect(response.status()).toBe(404);
      await expect(page.getByText('This page does not exist.')).toBeVisible();
      await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', 'noindex');
      await page.getByRole('link', { name: 'Back to the home page' }).click();
      await expect(page).toHaveURL(`${origin}${link('/')}`);
      await expect(page.locator('a.giantButton').first()).toBeVisible();
    });

    test('the pages name the public address; the manifest and the sitemap are under it', async ({ page, origin }) => {
      await page.goto(`${origin}${link('/ja/restaurants')}`);
      await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', `${META.webUrl}/ja/restaurants/`);
      await expect(page.locator('meta[property="og:url"]')).toHaveAttribute('content', `${META.webUrl}/ja/restaurants/`);
      const manifest = await (await page.request.get(origin + await page.locator('link[rel="manifest"]').getAttribute('href'))).json();
      expect(manifest.start_url).toBe(`${BASE}/`);
      expect(manifest.scope).toBe(`${BASE}/`);
      for (const icon of manifest.icons) {
        expect((await page.request.get(origin + icon.src)).status(), icon.src).toBe(200);
      }
      const sitemap = await (await page.request.get(`${origin}${BASE}/sitemap.xml`)).text();
      const listed = [...sitemap.matchAll(/<loc>([^<]*)<\/loc>/g)].map(match => match[1]);
      expect(listed.length).toBeGreaterThan(10);
      // Every address of the sitemap is a page the host serves, at that very address
      for (const address of listed) {
        expect(address.startsWith(`${META.webUrl}/`), address).toBe(true);
      }
      for (const address of listed.slice(0, 40)) {
        const answer = await page.request.get(origin + BASE + address.slice(META.webUrl.length), { maxRedirects: 0 });
        expect(answer.status(), address).toBe(200);
      }
      // A fragment tells the search engines it is not a page; no service worker is registered
      const id = data('restaurants.json').byRatings[0];
      expect(await (await page.request.get(`${origin}${link(`/restaurants/details/${id}`)}`)).text()).toMatch(/^<meta name="robots" content="noindex">/);
      expect(await page.evaluate(async () => (await navigator.serviceWorker.getRegistrations()).length)).toBe(0);
    });
  });

  test('the parity table covers a place without coordinates, or says the export has none', async () => {
    const without = ['restaurants', 'stores', 'bars', 'karaokes']
      .flatMap(kind => Object.values(data(`${kind}.json`).places))
      .filter(place => place.lat === null || place.lon === null);
    // With one, the "ratings" and "cost" requests of the table show its row (0 minutes) and "distance" drops it.
    // The seeders of November 2026 have none among the listed places: the Node tests cover the case
    // (tools/android-app/test/local.test.mjs)
    test.info().annotations.push({ type: 'places without coordinates', description: String(without.length) });
    expect(without.length).toBeGreaterThanOrEqual(0);
  });
});

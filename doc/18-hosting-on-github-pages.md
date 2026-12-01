# Hosting the website on GitHub Pages, for free

Written as a proposal in November 2026 and built in December 2026 (branch `github-pages`). At the time of
writing the code and the workflow exist and are tested on a laptop; **the site has not been published yet**, so
nothing here was observed on GitHub Pages itself (see "Not verified").

**Short answer: yes, it is possible.** GitHub Pages serves files, nothing else: no PHP, no database. WhereTo
can live with that since the stand-alone Android app (docs 14 and 16): the export made for the APK is already the
whole site as files, with the search, the filters, the distances and the lunch suggestion computed in the
browser. Laravel and PostgreSQL then only run when the site is built, in a GitHub Actions workflow, and the
visitors get files. No server to pay for or to maintain.

It is not "publish the export as it is", though. The export was made for a phone app, and three things differ
for a website: the address the pages assume, what the app mode removed and a website wants back, and what search
engines are told. The export has a **web variant** for that. How to use it is in
[`tools/android-app/README.md`](../tools/android-app/README.md), "The website on GitHub Pages"; this note says
what was decided and why.

## What it is made of

| | |
|---|---|
| The export | `php artisan app:export-static <dir> --web=<public address>`; on a laptop `npm run export:web` in `tools/android-app/`, into `web/export/` |
| Its size | 19 MB, about 1265 files, 1242 of them HTML pages (every page and place, in English and Japanese) |
| Its data | `app-data/`: the lists, tags and coordinates that `whereto-local.js` searches in the browser |
| The mode | `App\Support\Standalone`: `web()`, `basePath()`, `link()`; set by the export command only, never from `.env` |
| Publishing | `.github/workflows/pages.yml`, when `master` changes |

The limits of GitHub Pages are far away: a published site may be 1 GB, with a soft limit of 100 GB of traffic a
month.

## What the web variant changes

Everything follows from one value, the public address given to the export
(`https://flochrislas.github.io/WhereTo`).

### 1. The address of the site

A project's site is served under the name of its repository: `https://flochrislas.github.io/WhereTo/`. The
app's export writes every link from the root of the host, which is right in the Android app and wrong there:
`/ja/restaurants` would lead to `https://flochrislas.github.io/ja/restaurants`, outside the site.

Three ways out were considered:

| Way | Address | Cost | Change in the code |
|---|---|---|---|
| **A. A base path in the export** | `flochrislas.github.io/WhereTo/` | free | yes |
| B. The account's own site | `flochrislas.github.io/` | free | none for the address |
| C. A domain name | for example `whereto.example` | the domain, every year | none for the address |

**A was built**: it keeps everything in this repository, for free. The base path is the folder of the public
address (`/WhereTo`), and starts every address a page loads or follows: `Standalone::asset()` for the files,
`Standalone::link()` (through `LocaleUrl::route()`) for the pages and the `data-*-url` attributes,
`Tags::sprite()` for the icons. The page tells the script (`data-base-path` on `<html>`), which finds its data
with it and reads the addresses without it. The files themselves are at the same places as in the app's export.

The capitals of the address matter: on other project sites of GitHub Pages, the name of the repository in
another case answers 404 (checked in December 2026 on `microsoft.github.io/TypeChat/` and `/typechat/`). So the
site is at `/WhereTo/` only, and the export writes the name as GitHub does.

B needs a repository named `flochrislas.github.io` and a token to publish into it. C is the only address that
survives a move to another host. Both come at no extra work now: the base path is empty when the address has no
folder (`--web=https://whereto.example`, or the repository variable `PAGES_URL` for the workflow).

### 2. A final slash on the links

A page is the file `ja/restaurants/index.html`. A file host serves it at `/ja/restaurants/`, and answers the
address without the slash with a redirection. So the web variant writes its links, its canonical addresses and
its sitemap with the slash: without it every click, and every details fragment, would cost one more request.
An address typed without the slash still arrives, through the redirection.

### 3. What the app mode removed

| In the APK export | In the web variant |
|---|---|
| "Copy URL" hidden (an app page has no public address) | shown, with the public address of the place's page |
| No web manifest | the manifest, with its addresses after the base path |
| No `sitemap.xml` (a route of Laravel, not exported) | written as a file, on the public address |
| No page for an unknown address | `404.html`: the site's own "not found" page (also new on the Laravel site) |
| A place's missing link is not printed | the same |
| The lunch suggestion follows the visitor's clock, read as Tokyo time | the same |

### 4. An address that lasts

`/restaurant/details/12/` carries the id of the place, and every publication rebuilds the database from the
seeders. So the id is written in the seeder (`'id' => 12`, doc 03) and no longer the position of the block:
removing a place, or adding one anywhere, leaves the addresses of all the others as they are, and the number
of a removed place is never given to another (the seeder records the highest id it ever gave). The Laravel site
gains the same each time it is seeded again.

### 5. What search engines are told

- **The canonical address.** Every page names its canonical address and `og:url` on `APP_URL`
  (`App\Support\PublicUrl`). The export sets `APP_URL` to the public address for its run, so the pages, the
  hreflang links and the sitemap all name the Pages site.
- **The fragments.** On the Laravel site, the details fragments carry an `X-Robots-Tag: noindex` header
  (doc 10). Pages cannot set headers, so each details fragment of the web variant starts with
  `<meta name="robots" content="noindex">`. The results fragments under `app-data/` are not linked from any
  page and carry nothing.
- **`robots.txt` cannot work on a project site.** Crawlers only read the one at the root of the host,
  `flochrislas.github.io/robots.txt`, which belongs to another repository. So the export writes `robots.txt`
  only for a site at the root of its host (ways B and C), and the sitemap of a project site has to be given to
  the search engines by hand (Google Search Console), since nothing can point to it.
- **Two sites at once.** If the Laravel site stays online next to the Pages one, one of them must be the
  canonical one, or they compete. Not decided.

## Decided against, for now: the service worker

The Laravel site has a service worker (`sw.js`) that keeps the pages for offline use. The web variant has none.
Under a base path and with the redirections of a file host it would need its own rules, and a worker that goes
wrong keeps serving its mistakes to the visitors who already have it, which is hard to undo from a host where
nothing but files can be changed. The manifest alone lets a phone add the site to its home screen; offline use
is what the Android app is for.

## Publishing

`.github/workflows/pages.yml`, when `master` changes in `source/` or `tools/android-app/`:

1. make the web export (`node export.mjs --direct --web=<address>`, with a PostgreSQL service);
2. run the tests on it (`npm run test:web`): the Node tests, then the browser spec on the export served the way
   Pages serves it, with the parity of the search against Laravel's own answers;
3. hand `web/export/` to Pages (`actions/upload-pages-artifact`, then `actions/deploy-pages`).

If a test fails, nothing is published and the site stays as it was. A pull request that changes what makes the
site (`source/`, `tools/android-app/`, the workflow) runs steps 1 and 2 and keeps the files for a day as an
artifact of the run, without publishing: a change that would break the export is seen before its merge. The
publishing job alone has the rights to publish (`pages: write`, `id-token: write`), and only runs on `master`:
a run started by hand on another branch exports and tests, and publishes nothing.

Once, in the repository's settings: Pages > Source > "GitHub Actions". Until then the publishing job fails.

Correcting a restaurant then becomes: edit the seeder, merge into `master`, and the site is up to date a few
minutes later.

## What changes for the visitors and for the upkeep

- **Faster and always up.** Files from GitHub's network, no PHP to wake up, no database to keep alive.
- **Nothing to maintain**: no VM, no Nginx, no PHP and PostgreSQL upgrades, no certificate (doc 06 describes
  all of it for the Laravel hosting).
- **More to download on a first search.** The lists of a kind are fetched by the browser the first time it
  filters: one data file and one HTML fragment with every row, then nothing more.
- **JavaScript does everything that depends on the visitor.** The default lists are in the HTML, as today; a
  filtered or sorted list needs the script.
- **No offline use**, unlike the Laravel site (see the service worker above).
- **Laravel stays the way to build.** The seeders, the views and the tests do not move. Only the place where
  PHP runs changes: at build time, not at each visit.
- **Whatever needs a server is out**: a form, an account, anything saved for a visitor. The site has none today.

## The conditions of GitHub Pages

- The published site: 1 GB at most. The repository: 1 GB recommended.
- Traffic: a soft limit of 100 GB a month. Requests may be rate-limited (answer 429).
- A deployment times out after 10 minutes. The soft limit of 10 builds an hour does not apply to a site
  published by a workflow of one's own.
- Not for a business: no online shop, nothing mainly aimed at commercial transactions. A personal guide of
  places is within the rules; advertising or selling through it would have to be checked against them.
- Free for a public repository, which this one is.

## Not verified

- **Nothing of this site was served by GitHub Pages yet.** The preview imitates it: the redirection of an
  address without its final slash, the query string kept, was observed on other project sites (December 2026);
  `404.html` served for an unknown address is from the documentation. Two known differences, without effect on
  the tests: the real host redirects to a full address, and also serves `page.html` at `/page`. The content
  types and the caching of the real host are not observed.
- Whether a search engine obeys the robots `noindex` at the top of a fragment, a file with no `<head>` of its own.
- The workflow has never run: its syntax was checked, the versions of the actions are the current ones, but the
  first run is the test.
- "Add to home screen" from the manifest alone, without a service worker, was not tried on a phone.
- The weight of a first search on a slow phone connection was not measured.
- Whether the site, as it would be used, is within the "not commercial" rule is for the owner to judge.

## What is left to do

1. Turn Pages on in the settings (Source: GitHub Actions), merge, and watch the first publication.
2. Go through "Not verified" on the real address.
3. Give the sitemap to the search engines, if the site should be found.
4. If the Laravel site is kept: decide which address is the canonical one.

## Sources

- [GitHub Pages limits](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits):
  sizes, traffic, builds, the prohibited uses.
- [What is GitHub Pages?](https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages):
  project sites and account sites, and their addresses.
- [Using custom workflows with GitHub Pages](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages):
  publishing from a workflow.
- [`tools/android-app/README.md`](../tools/android-app/README.md): the export, its tests, the two workflows.

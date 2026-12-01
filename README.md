# WhereTo

[![CI](https://github.com/flochrislas/WhereTo/actions/workflows/ci.yml/badge.svg)](https://github.com/flochrislas/WhereTo/actions/workflows/ci.yml)
[![Website](https://github.com/flochrislas/WhereTo/actions/workflows/pages.yml/badge.svg)](https://github.com/flochrislas/WhereTo/actions/workflows/pages.yml)

A small website that helps you pick a place in Shibuya, Tokyo: restaurants for lunch, stores, bars and karaoke. Places are tagged, scored and geolocated; the site filters by tag, sorts by rating, cost or walking distance from your position, and suggests a lunch spot around noon. In English and Japanese.

**Use it:**

- **The website: https://flochrislas.github.io/WhereTo/**
- **The Android app:** the APK of the [latest release](https://github.com/flochrislas/WhereTo/releases/latest), installed by hand. It holds the site and its data, and works with no network.

Personal project, started in 2017, upgraded in November 2026 to Laravel 13 / PHP 8.5 / PostgreSQL 18.

## How it is made

WhereTo is a Laravel application, and the places are written in its seeders (`source/database/seeders/`): they are the source of the data, the database is rebuilt from them at will.

The public website and the Android app are that same application **exported as files**: every page is rendered once, and the search, the filters, the distances and the lunch suggestion are computed in the browser. Laravel and PostgreSQL only run when the site is built, so the website is hosted for free on GitHub Pages, with no server to maintain. The Laravel application can also be served as a normal website ([`doc/06-deploy-production.md`](doc/06-deploy-production.md)).

Correcting a place is: edit its seeder, merge into `master`, and the website is up to date a few minutes later.

## Layout

| Folder | Content |
|---|---|
| [`source/`](source/) | The Laravel application |
| [`dev/`](dev/) | Podman compose development environment (app on http://localhost:8010) |
| [`doc/`](doc/) | Documentation, numbered notes: technologies, architecture, data model, dev setup, deployment, the Android app, hosting on GitHub Pages... Start with [`doc/README.md`](doc/README.md) |
| [`e2e/`](e2e/) | Browser tests (Playwright) of the public pages, on a phone and a desktop viewport, in Chromium and WebKit |
| [`tools/android-app/`](tools/android-app/) | The export of the site as files, its tests and preview, and the build of the Android APK |
| [`tools/freshness/`](tools/freshness/) | Keeps the data fresh: checks the places against Google Places, fills the Japanese names, and a local page to edit the seeders |
| [`tools/tag-icons/`](tools/tag-icons/) | Builds the small pictures shown next to the tags ([`doc/13`](doc/13-tag-icons.md)) |
| [`.github/`](.github/) | The workflows below, and Dependabot |

## What GitHub does

| Workflow | When | What |
|---|---|---|
| [CI](.github/workflows/ci.yml) | every pull request, and `master` when it changes | Pint, PHPStan, the tests on SQLite and PostgreSQL 18, then the browser tests |
| [Website](.github/workflows/pages.yml) | `master` changes | exports the site, tests the export, publishes it on GitHub Pages; a pull request exports and tests without publishing ([`doc/18`](doc/18-hosting-on-github-pages.md)) |
| [Release APK](.github/workflows/release-apk.yml) | a release is published | builds the Android app and attaches the APK to the release ([`tools/android-app/README.md`](tools/android-app/README.md)) |

## Quick start

```sh
cd dev
podman compose up -d        # builds the image, installs dependencies, migrates and seeds on first run
```

Then open http://localhost:8010. To run without containers, follow [`doc/05-dev-environment.md`](doc/05-dev-environment.md).

Tests, code style and static analysis, from `source/`:

```sh
php artisan test
vendor/bin/pint
vendor/bin/phpstan analyse
```

The website as files, on a laptop, from `tools/android-app/` (with the dev environment running):

```sh
npm run export:web          # the site as GitHub Pages gets it, into web/export/
npm run test:web            # the tests of the export
npm run preview:web         # http://localhost:8031/WhereTo/, served the way Pages serves it
```

## License

GPL-3.0, see [LICENSE](LICENSE).

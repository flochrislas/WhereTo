# Data model

The schema is defined by the migrations in `source/database/migrations/`. The real content of the app is in the seeders: there is no admin UI (removed in November 2026), and data edits are committed as "data update" commits to the seeders.

## Tables

### Places

All four place tables share the same core: `id`, `created_at`, `updated_at`, `name`, `name_ja`, `location` (a free-text area name such as "Shibuya"), `lat`, `lon` (nullable `decimal(10,7)`; they were floats before the upgrade), `points` (short summary shown in the list, truncated to 50 characters), `experience` (long personal review), `google_maps_link`, `official_website`, `business_status`, `google_place_id`.

`business_status` (string, not null, default `OPERATIONAL`) says whether the place is still in business. The `App\Enums\BusinessStatus` enum gives its meaning, through `businessStatus()` of the `Location` trait (no Eloquent cast: the method reads the raw value and turns an unknown one into `OPERATIONAL`, so a typo in a seeder never breaks a page; the `open()` scope still hides such a place from the lists): `OPERATIONAL`, `CLOSED_TEMPORARILY`, `CLOSED_PERMANENTLY` (Google's Places API values) `REPLACED` (another business is at the address) or `RELOCATED` (the place moved to another address). `isOpen()` is true for `OPERATIONAL` only, `label()` gives the wording of the page ("permanently closed", "temporarily closed", "replaced by another business", empty for an open place), `isGone()` is true for the two statuses that take the page out of the search engines. `google_place_id` (string, nullable) is Google's id of the place. Both are written into the seeders by the freshness tool (`11-data-freshness.md`); an open place has no `business_status` key in its seeder and gets the column default. Both columns come from the migration `2026_11_18_000000_add_business_status_to_places` and are in `$fillable`.

`name_ja` (string, nullable, migration `2026_11_19_000000_add_name_ja_to_places`, in `$fillable`) is the Japanese name of the place, shown first on the `/ja` pages (list rows, details heading, title and description, the `name` of the JSON-LD); the English pages never show it. It is read through `translatedName($locale)` and `nameIn($locale)` of the `Location` trait (an empty value counts as none), and it is what `hasContentIn('ja')` checks: a place without it keeps its Japanese page `noindex`, out of the `hreflang` lists and out of the sitemap (`12-multilingual-ui.md`). The names are written into the seeders by the freshness tool from OpenStreetMap (`11-data-freshness.md`, section 8), one `'name_ja' => '…',` line right after `'name'`, and fixed by hand when wrong. OpenStreetMap data is under the Open Database License (ODbL): using it obliges us to show the attribution "© OpenStreetMap contributors" with a link to <https://www.openstreetmap.org/copyright>, which the info page (`info/main.blade.php`) does in both languages. Keep that line as long as any `name_ja` comes from OpenStreetMap.

| Table | Extra columns |
|---|---|
| `restaurants` | `type` (cuisine, free text), `lunch_price` (yen), `visited`, `visit_date`, `tabelog_link`, `score_lunch` (0-4), `score_place` (0-3), `score_food` (0-3), `score_price` (0-2), `score_date` (0-2) |
| `stores` | `type`, `score` |
| `bars` | `type`, `visited`, `visit_date`, `tabelog_link`, `score`, `score_place`, `score_mingling`, `score_price` |
| `karaokes` | `area`, `visited`, `visit_date`, `score` |

The scales of the restaurant scores are in `App\Support\Scores`, and shown to the visitor from the details and the list ([21-score-scales.md](21-score-scales.md)).

### Tags

`restaurant_tags`, `store_tags`, `bar_tags`, `karaoke_tags` all have `id`, timestamps, `label` (string, used as the search key), `type` (unsigned int, drives the tag colour in the UI through the `tagTypeNN` CSS class and the sort order of the tag cloud) and `weight` (unsigned int, secondary sort order). Higher `type` and `weight` are listed first. The restaurant types: 100 dishes, 80 cuisines, 60 features, 40 kinds of place, 25 kinds of payment (`RestaurantTag::PAYMENT_KIND`), 20 payment methods (`RestaurantTag::PAYMENT`, in the details of a place only, not in the tag cloud; doc 20).

Pivot tables `restaurant_restaurant_tag`, `store_store_tag`, `bar_bar_tag`, `karaoke_karaoke_tag` hold the two foreign keys (`foreignId()->constrained()->cascadeOnDelete()`) and no primary key or timestamps.

### Other tables

| Table | Purpose |
|---|---|
| `restaurant_types` | Lookup list of cuisine labels, seeded. Not referenced by `restaurants.type`, which is free text. |
| `sessions`, `cache`, `cache_locks`, `jobs`, `job_batches`, `failed_jobs` | Created by the skeleton migrations. `cache` is used; `sessions` only with `SESSION_DRIVER=database`. There is no `users` table any more: the admin accounts went away with the admin (November 2026). |
| `migrations` | Laravel bookkeeping. |

## Eloquent relationships

```
Restaurant  belongsToMany RestaurantTag   (tags / tagsCached)
Store       belongsToMany StoreTag
Bar         belongsToMany BarTag
Karaoke     belongsToMany KaraokeTag
RestaurantTag / StoreTag / BarTag / KaraokeTag  belongsToMany back to the place
```

`attachTags([...labels])` on a place looks up existing tag rows by label (`whereIn`) and attaches them; tags must be created first (hence the seeder order).

The `Location` trait adds `fillCoordinatesFromString('lat, lon')`, which parses and saves coordinates (a trailing third value such as a zoom level pasted from a URL is ignored; some seed entries have one), and `fillCoordinatesFromGoogleLink()`, which extracts the map centre from a Google Maps URL (documented as imprecise). The seeders use the string version.

## Seeders

Seeders live in `database/seeders/` (namespace `Database\Seeders`). `DatabaseSeeder` runs, in order: restaurant types, restaurant tags, restaurants, store tags, stores, bar tags, bars, karaoke tags, karaokes, then flushes the cache. Every seeder starts with a `DELETE` on its table, so `php artisan db:seed` is the "reload the data" operation.

**Every place carries its id**, as the first key of its block: `'id' => 12`. The id is the number in the addresses of the place (`/restaurant/details/12`), which people share and save and search engines index, while the database is rebuilt from the seeders at will (at every publication of the GitHub Pages site, doc 18). Left to the database, the number would be the position of the block, and would pass to another place as soon as a place is removed or added above. So:

- an id never changes, and each kind has its own numbers (restaurant 12 and store 12 are two places);
- a number is never given twice. Each place seeder keeps the record, `public const HIGHEST_ID_GIVEN = 238;` at the top of its class: a new place takes the next number and raises the constant, a removal leaves it alone. The seeder editor does both (`11-data-freshness.md`, section 9); a place added by hand must do the same, and the tests refuse an id above the constant;
- a place that closed keeps its block and its id, with a `business_status`; a removed place takes its number away with it, for good;
- `id` is in `$fillable` of the four models for that purpose. `tests/Architecture/PlaceSeedersTest.php` seeds the real seeders and checks that the places have exactly the ids written; the reader of the freshness tool refuses a seeder where an id is used twice or a place has none.

The tags and the restaurant types have no written id: their addresses use the label.

## Cache keys

Everything is cached with `rememberForever`. The seeder flushes the cache; any other data change (SQL, tinker) requires `php artisan cache:clear`. Laravel 13 refuses to unserialize cached objects unless their classes are listed in `cache.serializable_classes`; `config/cache.php` lists the eight place/tag models, the Eloquent `Collection` and the `Pivot` class that tags loaded through `belongsToMany` carry (`business_status` is stored as a plain string in the cached models, so the enum needs no entry).

| Key | Content |
|---|---|
| `all_restaurants_tags`, `all_stores_tags`, ... | Tag cloud for the filter page |
| `All-Restaurant`, `All-Store`, ... | Unfiltered results (open places only, like every results key) |
| `<Model>-md5(op + ',' + tags)` | Results for a given tag combination, prefixed with `cost` when sorted by cost and `l<N>-` when limited |
| `l100-All-Restaurant` | The 100 best restaurants used by the suggestion |
| `restaurant-<id>-tags`, `bar-<id>-tags`, ... | Tags of one place, for the details view |
| `sitemap-en-ja` | The sitemap XML; the key names the languages (`config('app.locales')`) so a new one rebuilds it |

Distances are never cached because they depend on the visitor's position.

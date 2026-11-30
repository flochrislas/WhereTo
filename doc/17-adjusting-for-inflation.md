# Adjusting for inflation

The prices in the data were written around 2018, in Tokyo. In November 2026 they were all raised to
2026 levels, on the branch `inflation-prices`. This note says what was changed, by how much, and from which
figures.

The adjustment is an estimate: nobody went back to the restaurants. A price in the app is now "what this lunch
probably costs in 2026", not a price read on a menu.

## The rates

| What | Rate | Basis |
|---|---|---|
| Restaurant and bar prices | +25% (× 1.25) | Japan's "eating out" (外食) consumer price index |
| Store prices (glasses, watches, sneakers) | +15% (× 1.15) | Japan's all-items consumer price index |

Two rates, because eating out became more expensive faster than prices in general.

### Eating out: +25%

The index of eating out (2020 = 100) was 96.0 in January 2018 and 118.6 in February 2026: +23.5%. It was still
rising by about 4% a year in 2026 (Tokyo: +4.1% to +4.6% over a year, month after month, from January to July
2026; +4.7% for restaurant meals in November 2026). Carried on to November 2026, that gives about 122, so about
+26% since 2018, rounded down to +25%.

| Year (January) | Index of eating out |
|---|---|
| 2018 | 96.0 |
| 2019 | 97.0 |
| 2020 | 100.2 |
| 2021 | 99.9 |
| 2022 | 101.0 |
| 2023 | 106.9 |
| 2024 | 110.6 |
| 2025 | 114.0 |
| 2026 (February) | 118.6 |

The narrower index of "general eating out" (一般外食) stood at 121.0 in February 2026.

### Everything else: +15%

The all-items index (2020 = 100) was 99.6 on average in 2018 and 114.3 in August 2026, with 114.9 seen in a
table published in November 2026: +15%.

### What is not certain

- The eating-out figures come from a site that does not state its region. They are probably nationwide, not
  Tokyo only. The Tokyo index level of eating out for 2018 was not found; only Tokyo's yearly changes of 2025
  and 2026 were.
- The last months (March to November 2026) are an extrapolation at about 4% a year.
- The 114.9 of the all-items index was in a table that names neither its month nor its area in what was read.
- A luxury watch or a pair of glasses did not necessarily follow the all-items index.

## What was changed

Only three files: `source/database/seeders/RestaurantsTableSeeder.php`, `BarsTableSeeder.php` and
`StoresTableSeeder.php`. No code and no test depends on a price level.

- **The lunch prices**: the 245 `lunch_price` values, × 1.25, rounded to the nearest 10 yen (a half goes up).
  They now run from 500 to 2500 yen. Examples: 800 → 1000, 900 → 1130, 950 → 1190, 980 → 1230, 1000 → 1250,
  1080 → 1350, 1200 → 1500.
- **The amounts in the texts** (`points` and `experience`): about 300.
  - Restaurants and bars: × 1.25, rounded to the nearest 10 yen, the same rule as the lunch price, so a text
    and its `lunch_price` still agree. "I paid 1200 yen" became "I paid 1500 yen"; "a thousand yen" became
    "1250 yen"; sushi at 98 yen became 120 yen.
  - Stores: × 1.15, rounded to the thousand. "5 to 30 thousand yen" became "6 to 35 thousand yen"; "above
    30,000 yen" became "above 35,000 yen", "above 100,000 yen" became "above 115,000 yen".
- **Two typos fixed before adjusting**: "100yen pasta lunch" and "pasta (less than 100 yen)" meant 1000, and
  became 1250.

Left as they were:

- the 100 yen shops ("All items are sold for 100 yen": still true), their type and their tag;
- "1000yen bills only" (what a ticket machine accepts, not a price);
- every number that is not a price: sizes in cm, grams, minutes, times of day, "109", floors.

## What it means for the reviews

The reviews are written in the first person and in the past ("I paid 1200 yen for..."). After the adjustment
they state amounts that were never paid. This was accepted so that the texts and the price column agree. The
judgements ("cheap", "overpriced", the price score) were not touched: they compare a place with the others, and
all moved together.

## How it was done and checked

A one-off script (not kept in the repository) rewrote the seeders: the `lunch_price` lines, then in the texts
every number followed by "yen", the first number of a range ("850 to 1000 yen"), the "thousand yen" amounts, and
a hand-made list of the amounts written without "yen" ("1080 for regular, 1280 for big"). Every number of the
texts that the script left unchanged was then listed and read: two amounts had been missed ("1100+ yen", "about
10 thousand yen") and were fixed by hand.

Checks: `php -l` on the seeders, the PHP suite (195 passed, 1 skipped), the tests of the seeder editor (198),
and an export of the stand-alone app (`npm run export` in `tools/android-app/`), which rebuilds a database from
the seeders and showed the new prices on the restaurants page.

## Doing it again

Do not run such a script twice on the same data: the rates would compound. The base of the current prices is
**November 2026**. A later adjustment starts from there: take the index of eating out for the new date, divide
it by its value of November 2026 (about 122 on the 2020 base, to be confirmed with the published figure), and
apply that ratio.

A database built before the change keeps the old prices until it is seeded again (`php artisan migrate:fresh
--seed`, which drops its content), and a phone keeps them until a new APK is installed.

## Sources

- [外食の物価指数 (opengov.jp)](https://opengov.jp/prices/cpi/food/eating-out/): the index of eating out,
  2018 to February 2026, from the Statistics Bureau's consumer price index.
- [Japan historical CPI (rateinflation.com)](https://www.rateinflation.com/consumer-price-index/japan-historical-cpi/):
  the all-items index, 2018 average and the months of 2026.
- [東京の物価, July 2026 (Tokyo Metropolitan Government)](https://www.toukei.metro.tokyo.lg.jp/bukka/2026/bk2671data.htm):
  Tokyo's yearly change of eating out in 2026 (the pages of the other months are next to it).
- [e-Stat, 2020-base Consumer Price Index](https://www.e-stat.go.jp/en/dbview?sid=0003427113): the official
  tables (the 114.9 of November 2026).
- [Tokyo core inflation, November 2026 (edgeconsultancykw.com)](https://edgeconsultancykw.com/tokyo-core-inflation-rises-2-9-percent-november-energy-largest-contributor/):
  restaurant meals +4.7% over a year in Tokyo.

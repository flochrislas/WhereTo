# 21. What the scores mean

Written in December 2026. A restaurant has five scores (`score_lunch` 0-4, `score_food` and `score_place` 0-3, `score_price` and `score_date` 0-2). Their scales were written as tooltips in the details view since 2018, but the stylesheet of the tooltips was taken out in August 2019 (commit `6691ba0`), so a visitor saw "Lunch 2/4" and nothing that said what a 2 is. The Info page lists the scales too, in older words of its own ("horrible" for a place, "good deal" for a price) and in English only, but its link in the header is hidden.

## The scales

`App\Support\Scores::restaurant()` gives them, keyed by the name of the score in the stylesheet (`lunch`, `food`, `place`, `price`, `date`), each with its column, its label, what it measures and the word of each value from 0. The words are in `lang/en/scores.php` and `lang/ja/scores.php`. The highest score is the last word, so the "/4" of a tile is counted from the scale.

| Score | Scale |
|---|---|
| Lunch (`score_lunch`) | 0 horrible, 1 meh..., 2 good, 3 great, 4 excellent |
| Food (`score_food`) | 0 poor, 1 good, 2 delicious, 3 divine |
| Place (`score_place`) | 0 horrid, 1 decent, 2 very nice, 3 fantastic |
| Cost (`score_price`) | 0 overpriced, 1 correct, 2 great deal |
| Date (`score_date`) | 0 bad, 1 decent, 2 great |

One entry per score, and not one sentence per word in `lang/ja.json`: "decent" is ふつう for a place and まあまあ for a date, "great" is とてもよい for a lunch and ぴったり for a date. "meh..." is 微妙. A test checks that every language has the same scores with the same number of values.

The bars, the stores and the karaokes have scores without a written scale: nothing explains them yet.

## In the details: a tile opens its scale

The price of the lunch and the five scores are buttons (`data-scale`, `aria-expanded`, `aria-controls`). A press shows, under the row, the panel of that score: what it measures and the whole scale, with the value of the place filled in the colour of the score (`aria-current`). A second press closes it, and one panel is open at a time. The price is not a score: its panel only says "Estimated price for a lunch". The open tile is tinted with the colour of its score; nothing else marks the tiles as buttons.

The panels are in the HTML of the details (`components/score-scale.blade.php`), hidden: the same press works on a phone and with a mouse or a keyboard, on the standalone page of a place and in the stand-alone app. `toggleScale` of `whereto.js` does it, from one click listener on the document since the details arrive later as a fragment.

## In the list: the "?" of the header

The list shows bare numbers under "dst.", "cost", "lunch", "food" and "place". A round "?" after "Name & Type" opens the legend: a `<dialog>` (`#scoreLegend`, in `restaurants/results.blade.php`) with the two columns that are not scores (the walking time, the price of a lunch) and the five scales. It is a sheet at the bottom of a phone and a box in the middle of a wider screen; the cross, the Escape key and a click around it close it.

## In the seeder editor

The form of a restaurant (`npm run edit`, section 9 of `11-data-freshness.md`) reminds the scale next to each score field ("0 horrible · 1 meh... · 2 good · 3 great · 4 excellent"), and the field takes the range of the scale (`min`, `max`). The words are a copy, `SCORE_SCALES` of `tools/freshness/lib/editor.js`, sent to the page by `GET /api/places`; a test of the tool compares the copy with `lang/en/scores.php`. The page and the server both refuse a score outside its scale.

## Tests

- `source/tests/Feature/ScoreScalesTest.php`: the scales, the tiles and their panels with the value of the place, the Japanese page, the legend of the list.
- `e2e/tests/scores.spec.js`: a tile opens and closes its scale, one at a time, by a click and by the keyboard; the standalone page in Japanese; the legend opened and closed three ways.
- `tools/freshness/test/editor.test.js` (the copy of the scales) and `e2e/tests/editor.spec.js` (the reminders in both forms).

<?php

namespace Tests\Feature;

use App\Models\Restaurant;
use App\Support\Scores;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

/**
 * What the scores of a restaurant mean, told to the visitor: a tile of the details opens its scale, and the "?" of
 * the list opens the legend of every column (doc/21-score-scales.md).
 */
class ScoreScalesTest extends TestCase
{
    use RefreshDatabase;

    private function restaurant(): Restaurant
    {
        return Restaurant::create([
            'name' => 'Scored one', 'type' => 'T', 'lat' => 35.6586, 'lon' => 139.7016, 'points' => 'p', 'lunch_price' => 1200,
            'score_lunch' => 1, 'score_food' => 3, 'score_place' => 0, 'score_price' => 2, 'score_date' => 1,
        ]);
    }

    public function test_the_scales_are_those_of_the_five_scores_of_a_restaurant(): void
    {
        $scales = Scores::restaurant();
        $this->assertSame(['lunch', 'food', 'place', 'price', 'date'], array_keys($scales));
        $this->assertSame(['score_lunch', 'score_food', 'score_place', 'score_price', 'score_date'], array_column($scales, 'column'));
        $this->assertSame(['horrible', 'meh...', 'good', 'great', 'excellent'], $scales['lunch']['levels']);
        // The highest value of a score is the last of its scale: the details print "3/4", "2/3"
        $this->assertSame([4, 3, 3, 2, 2], array_map(fn (array $scale) => count($scale['levels']) - 1, array_values($scales)));
    }

    public function test_every_language_has_the_whole_scales(): void
    {
        $english = require lang_path('en/scores.php');
        $this->assertSame(array_keys(Scores::restaurant()), array_keys($english));
        foreach (array_slice(config('app.locales'), 1) as $locale) {
            $file = lang_path($locale.'/scores.php');
            $this->assertFileExists($file, "lang/$locale/scores.php is missing");
            $translated = require $file;
            $this->assertSame(array_keys($english), array_keys($translated), $locale);
            foreach ($english as $key => $scale) {
                $this->assertIsString($translated[$key]['title'], "$locale $key");
                $this->assertNotSame('', $translated[$key]['title'], "$locale $key");
                // The same number of values, each with a word
                $this->assertCount(count($scale['levels']), array_filter($translated[$key]['levels'], fn ($word) => is_string($word) && $word !== ''), "$locale $key");
                $this->assertTrue(array_is_list($translated[$key]['levels']), "$locale $key");
            }
        }
    }

    public function test_a_score_tile_of_the_details_opens_its_scale_with_the_value_of_the_place(): void
    {
        $html = $this->get(route('restaurants.details', $this->restaurant()->id))->assertOk()->getContent();
        // The tile is a button that controls its panel, closed at first
        $this->assertMatchesRegularExpression('/<button type="button" class="detail score lunch"\s+data-scale="lunch" aria-expanded="false" aria-controls="scale-lunch">/', $html);
        $this->assertStringContainsString('1/4', $html);
        $lunch = $this->panel($html, 'lunch');
        $this->assertStringContainsString('hidden', $lunch['tag']);
        $this->assertStringContainsString('Global score for enjoying the lunch', $lunch['html']);
        $this->assertSame(['0 horrible', '1 meh...', '2 good', '3 great', '4 excellent'], $lunch['levels']);
        $this->assertSame('1 meh...', $lunch['current']);
        // Each score has its panel, with the value of the place marked: the lowest and the highest too
        $this->assertSame('3 divine', $this->panel($html, 'food')['current']);
        $this->assertSame('0 horrid', $this->panel($html, 'place')['current']);
        $this->assertSame('2 great deal', $this->panel($html, 'price')['current']);
        $this->assertSame('1 decent', $this->panel($html, 'date')['current']);
        // The price of the lunch is not a score: its tile says what the number is
        $this->assertStringContainsString('data-scale="cost"', $html);
        $this->assertStringContainsString('Estimated price for a lunch', $this->panel($html, 'cost')['html']);
        $this->assertSame([], $this->panel($html, 'cost')['levels']);
        // The tooltips nothing showed are gone
        $this->assertStringNotContainsString('absolute-tooltip', $html);
    }

    public function test_the_scales_are_translated_and_the_standalone_page_has_them(): void
    {
        $id = $this->restaurant()->id;
        $lunch = $this->panel($this->get("/ja/restaurants/details/$id")->assertOk()->getContent(), 'lunch');
        $this->assertStringContainsString('ランチの総合評価', $lunch['html']);
        $this->assertSame('1 微妙', $lunch['current']);
        // A word shared by two scales in English has its own translation in each
        $japanese = $this->get("/ja/restaurants/details/$id")->getContent();
        $this->assertContains('1 ふつう', $this->panel($japanese, 'place')['levels']);
        $this->assertSame('1 まあまあ', $this->panel($japanese, 'date')['current']);
        $single = $this->get(route('restaurants.details.single', $id))->assertOk()->getContent();
        $this->assertSame('1 meh...', $this->panel($single, 'lunch')['current']);
    }

    public function test_the_list_has_a_legend_of_its_columns_behind_a_question_mark(): void
    {
        $html = $this->get('/restaurants')->assertOk()->getContent();
        $this->assertMatchesRegularExpression('/<button type="button" id="scoreLegendButton"[^>]*aria-haspopup="dialog"[^>]*aria-label="What the scores mean"[^>]*>\s*\?\s*<\/button>/', $html);
        $this->assertSame(1, preg_match('/<dialog id="scoreLegend"[^>]*>(.*?)<\/dialog>/s', $html, $dialog));
        // The five scales, none with a current value, and the two columns that are not scores
        foreach (['lunch' => '1 meh...', 'food' => '3 divine', 'place' => '3 fantastic', 'price' => '0 overpriced', 'date' => '2 great'] as $key => $level) {
            $scale = $this->panel($dialog[1], $key, 'legend');
            $this->assertContains($level, $scale['levels'], $key);
            $this->assertNull($scale['current'], $key);
            $this->assertStringNotContainsString('hidden', $scale['tag']);
        }
        $this->assertStringContainsString('Walking time, in minutes', $dialog[1]);
        $this->assertStringContainsString('Estimated price for a lunch', $dialog[1]);
        $japanese = $this->get('/ja/restaurants')->assertOk()->getContent();
        $this->assertStringContainsString('aria-label="スコアの見方"', $japanese);
        $this->assertStringContainsString('微妙', $japanese);
    }

    /**
     * The scale of a score in a page: its opening tag, its HTML, its levels as "value word" and the current one.
     *
     * @return array{tag: string, html: string, levels: list<string>, current: ?string}
     */
    private function panel(string $html, string $key, string $prefix = 'scale'): array
    {
        $this->assertSame(1, preg_match('/(<div class="scalePanel '.$key.'" id="'.$prefix.'-'.$key.'"[^>]*>)(.*?)<\/div>\s*<!-- \/scalePanel -->/s', $html, $panel), "no scale of $key");
        preg_match_all('/<li([^>]*)>(.*?)<\/li>/s', $panel[2], $items, PREG_SET_ORDER);
        $text = fn (string $item) => trim((string) preg_replace('/\s+/', ' ', strip_tags($item)));
        $current = array_values(array_filter($items, fn (array $item) => str_contains($item[1], 'aria-current="true"')));
        $this->assertLessThanOrEqual(1, count($current));

        return ['tag' => $panel[1], 'html' => $panel[2], 'levels' => array_map(fn (array $item) => $text($item[2]), $items), 'current' => $current ? $text($current[0][2]) : null];
    }
}

<?php

namespace Tests\Feature;

use App\Models\RestaurantTag;
use App\Support\FoodInfo;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Cache;
use Tests\TestCase;

/**
 * The food page (/food): every food tag of the restaurants with a short text on what the food is
 * (App\Support\FoodInfo, lang/en/food.php).
 */
class FoodInfoTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        Cache::flush();
        // One tag per food group, and one about the service, which is not a food
        RestaurantTag::create(['label' => 'ramen', 'type' => 100, 'weight' => 100]);
        RestaurantTag::create(['label' => 'japanese curry', 'type' => 100, 'weight' => 50]);
        RestaurantTag::create(['label' => 'thai', 'type' => 80, 'weight' => 100]);
        RestaurantTag::create(['label' => 'teishoku', 'type' => 40, 'weight' => 100]);
        RestaurantTag::create(['label' => 'no smoking', 'type' => 60, 'weight' => 100]);
    }

    /**
     * The food tags of the seeder: label => group, for the groups of the page.
     *
     * @return array<string, int>
     */
    private function foodTagsOfTheSeeder(): array
    {
        $seeder = (string) file_get_contents(database_path('seeders/RestaurantTagsTableSeeder.php'));
        preg_match_all("/'label'\s*=>\s*'((?:\\\\.|[^'])*)',\s*'type'\s*=>\s*'?(\d+)/", $seeder, $found, PREG_SET_ORDER);
        $tags = [];
        foreach ($found as [, $label, $type]) {
            if (in_array((int) $type, FoodInfo::GROUPS, true)) {
                $tags[stripslashes($label)] = (int) $type;
            }
        }

        return $tags;
    }

    public function test_every_food_tag_has_its_text_and_every_text_has_its_tag(): void
    {
        $tags = array_keys($this->foodTagsOfTheSeeder());
        $this->assertGreaterThan(50, count($tags), 'The tag seeder was not read as expected');
        $texts = require lang_path('en/food.php');

        $this->assertSame([], array_values(array_diff($tags, array_keys($texts))), 'Food tags without a text in lang/en/food.php');
        $this->assertSame([], array_values(array_diff(array_keys($texts), $tags)), 'Texts of lang/en/food.php whose tag is no longer a food tag of the seeder');
        foreach ($texts as $label => $text) {
            $this->assertIsString($text);
            $this->assertGreaterThan(40, strlen($text), "The text of '$label' is too short to explain anything");
        }
    }

    public function test_the_page_lists_the_food_tags_as_chips_that_lead_to_their_text(): void
    {
        $this->get('/food')->assertOk()
            ->assertSee('<title>'.config('app.name').' - Food Info</title>', false)
            ->assertSee('href="#food-ramen"', false)
            ->assertSee('id="food-ramen"', false)
            ->assertSee('href="#food-japanese-curry"', false)
            ->assertSee('id="food-japanese-curry"', false)
            ->assertSee('id="food-thai"', false)
            ->assertSee('id="food-teishoku"', false)
            ->assertSee('Slurping is not rude')
            ->assertSee(route('restaurants.main', ['tags' => 'japanese curry']))
            // A tag about the service is not a food
            ->assertDontSee('no smoking')
            ->assertDontSee('name="robots"', false);
    }

    public function test_the_groups_come_in_the_order_of_the_page_each_in_the_order_of_the_filter(): void
    {
        $labels = array_map(fn ($tags) => $tags->pluck('label')->all(), FoodInfo::groups());

        $this->assertSame([100 => ['ramen', 'japanese curry'], 80 => ['thai'], 40 => ['teishoku']], $labels);
    }

    public function test_the_japanese_page_has_japanese_labels_english_texts_and_is_not_indexed(): void
    {
        // No lang/ja/food.php yet: the texts are the English ones, marked as English
        $this->assertSame(['en'], FoodInfo::languages());

        $this->get('/ja/food')->assertOk()
            ->assertSee('料理ガイド')
            ->assertSee('ラーメン')
            ->assertSee('<p lang="en">Wheat noodles in a hot broth', false)
            ->assertSee(route('ja.restaurants.main', ['tags' => 'ramen']))
            ->assertSee('<meta name="robots" content="noindex">', false);
    }

    public function test_the_home_page_leads_to_the_food_page_in_its_language(): void
    {
        $this->get('/')->assertOk()->assertSee('href="'.route('food').'"', false)->assertSee('Food Info');
        $this->get('/ja')->assertOk()->assertSee('href="'.route('ja.food').'"', false)->assertSee('料理ガイド');
    }

    public function test_the_sitemap_has_the_food_page_in_the_languages_it_is_written_in(): void
    {
        $this->get('/sitemap.xml')->assertOk()
            ->assertSee('<loc>'.route('food').'</loc>', false)
            ->assertDontSee('<loc>'.route('ja.food').'</loc>', false);
    }
}

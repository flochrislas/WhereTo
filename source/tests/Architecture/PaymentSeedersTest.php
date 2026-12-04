<?php

namespace Tests\Architecture;

use App\Models\RestaurantTag;
use Tests\TestCase;

/**
 * The payment tags of the restaurants in their seeder (doc/20-payment-methods.md). The tag cloud offers the three
 * kinds of payment only, so a restaurant with a method and without its kind would never be found; and attachTags()
 * drops a label it does not know without a word, so a brand typed another way would vanish from the page.
 */
class PaymentSeedersTest extends TestCase
{
    /**
     * The tags of each attachTags() line of the restaurants seeder.
     *
     * @return list<list<string>>
     */
    private function tagLists(): array
    {
        preg_match_all('/->attachTags\(\[(.*?)\]\)/s', (string) file_get_contents(database_path('seeders/RestaurantsTableSeeder.php')), $lines);
        $this->assertNotEmpty($lines[1]);

        return array_map(function (string $line): array {
            // \\' : a quote inside a label
            preg_match_all("/'((?:[^'\\\\]|\\\\.)*)'/", $line, $labels);

            return array_map('stripslashes', $labels[1]);
        }, $lines[1]);
    }

    public function test_a_restaurant_with_a_payment_method_has_its_kind_of_payment(): void
    {
        $missing = [];
        foreach ($this->tagLists() as $tags) {
            foreach (RestaurantTag::PAYMENT_METHODS as $kind => $methods) {
                if (array_intersect($methods, $tags) !== [] && ! in_array($kind, $tags, true)) {
                    $missing[] = $kind.' missing next to '.implode(', ', array_intersect($methods, $tags));
                }
            }
        }
        $this->assertSame([], $missing);
    }

    /** "cash only" is what is said when no way to pay is known: with one, the details would not say it */
    public function test_a_cash_only_restaurant_has_no_other_payment_tag(): void
    {
        $payment = array_merge(array_keys(RestaurantTag::PAYMENT_METHODS), ...array_values(RestaurantTag::PAYMENT_METHODS));
        $cashOnly = array_filter($this->tagLists(), fn (array $tags): bool => in_array(RestaurantTag::CASH_ONLY, $tags, true));
        $this->assertNotEmpty($cashOnly);
        foreach ($cashOnly as $tags) {
            $this->assertSame([], array_values(array_intersect($payment, $tags)));
        }
    }

    /**
     * Words written among the tags of a restaurant that are no tag yet: kept for a tag to come, and dropped by
     * attachTags() meanwhile. A new word must be a seeded tag, or be added here knowingly. 'xxxxx' is the tag of the
     * template of a restaurant, in a comment at the end of the seeder.
     */
    private const WORDS_WITHOUT_A_TAG = ['maze soba', 'abura soba', 'tacos', 'salad', 'tantanmen', 'wantanmen', 'udon', 'xxxxx'];

    public function test_every_tag_of_a_restaurant_is_a_seeded_tag(): void
    {
        preg_match_all("/'label'\s*=>\s*'([^']+)'/", (string) file_get_contents(database_path('seeders/RestaurantTagsTableSeeder.php')), $seeded);
        $this->assertNotEmpty($seeded[1]);
        // The payment labels are among them: a brand written another way would vanish from the page of the place
        $this->assertSame([], array_diff([RestaurantTag::CASH_ONLY, ...array_keys(RestaurantTag::PAYMENT_METHODS), ...array_merge(...array_values(RestaurantTag::PAYMENT_METHODS))], $seeded[1]));

        $unknown = array_diff(array_merge(...$this->tagLists()), $seeded[1], self::WORDS_WITHOUT_A_TAG);
        $this->assertSame([], array_values(array_unique($unknown)), 'Tags of RestaurantsTableSeeder.php that RestaurantTagsTableSeeder.php does not have');
    }
}

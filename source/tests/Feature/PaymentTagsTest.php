<?php

namespace Tests\Feature;

use App\Models\Restaurant;
use App\Models\RestaurantTag;
use Database\Seeders\RestaurantTagsTableSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Cache;
use Tests\TestCase;

/**
 * How to pay at the restaurants (doc/20-payment-methods.md): the three kinds of payment (RestaurantTag::PAYMENT_KIND)
 * are the last tags of the tag cloud, the methods (RestaurantTag::PAYMENT) are in the details of a place only, in a
 * row of their own.
 */
class PaymentTagsTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        Cache::flush();
        RestaurantTag::create(['label' => 'ramen', 'type' => 100, 'weight' => 100]);
        RestaurantTag::create(['label' => 'teishoku', 'type' => 40, 'weight' => 0]);
        RestaurantTag::create(['label' => 'credit card', 'type' => RestaurantTag::PAYMENT_KIND, 'weight' => 3]);
        RestaurantTag::create(['label' => 'e-money', 'type' => RestaurantTag::PAYMENT_KIND, 'weight' => 2]);
        RestaurantTag::create(['label' => 'VISA', 'type' => RestaurantTag::PAYMENT, 'weight' => 18]);
        RestaurantTag::create(['label' => 'au PAY', 'type' => RestaurantTag::PAYMENT, 'weight' => 5]);
        RestaurantTag::create(['label' => RestaurantTag::CASH_ONLY, 'type' => RestaurantTag::PAYMENT, 'weight' => 0]);
    }

    /**
     * @param  array<string, mixed>  $attributes
     * @param  array<int, string>  $tags
     */
    private function restaurant(array $attributes, array $tags): Restaurant
    {
        $place = Restaurant::create($attributes + ['name' => 'Menya Test', 'type' => 'Ramen', 'lat' => 35.6586, 'lon' => 139.7016, 'points' => 'Rich broth', 'lunch_price' => 1000]);
        $place->attachTags($tags);

        return $place;
    }

    /**
     * The details of a place, cut in two: the payment row (null when there is none) and the rest of the page.
     *
     * @return array{?string, string}
     */
    private function details(string $url): array
    {
        $html = (string) $this->get($url)->assertOk()->getContent();
        if (preg_match('/<div class="detailRow">\s*<div class="detail payment".*?<\/div>\s*<\/div>/s', $html, $row) !== 1) {
            // No row found: none must be there under another markup either
            $this->assertStringNotContainsString('detail payment', $html);
            $this->assertStringNotContainsString('overlay="'.__('Payment').'"', $html);

            return [null, $html];
        }

        return [$row[0], str_replace($row[0], '', $html)];
    }

    public function test_the_cloud_ends_with_the_kinds_of_payment_and_leaves_the_methods_out(): void
    {
        $html = (string) $this->get('/restaurants')->assertOk()->getContent();
        preg_match_all('/<button type="button" class="tag tagType(\d+)"[^>]*data-tag="([^"]+)"/s', $html, $found);

        $this->assertSame(['ramen', 'teishoku', 'credit card', 'e-money'], $found[2]);
        $this->assertSame(['100', '40', '25', '25'], $found[1]);
        $this->assertStringNotContainsString('data-tag="VISA"', $html);
    }

    /** The seeder gives each payment tag its own weight: the order never depends on a tie */
    public function test_the_seeded_payment_tags_have_a_fixed_order(): void
    {
        RestaurantTag::query()->delete();
        $this->seed(RestaurantTagsTableSeeder::class);
        $payment = RestaurantTag::allCached()->filter(fn (RestaurantTag $tag): bool => $tag->isPayment());

        $this->assertSame([
            'credit card', 'e-money', 'QR payment',
            'VISA', 'Mastercard', 'JCB', 'AMEX', 'Diners', 'UnionPay',
            'Suica', 'iD', 'QUICPay', 'Edy', 'nanaco', 'WAON',
            'PayPay', 'au PAY', 'd-barai', 'Rakuten Pay', 'WeChat Pay', 'Alipay',
            RestaurantTag::CASH_ONLY,
        ], $payment->pluck('label')->values()->all());
        // They come after every other tag, and only the three kinds are offered in the cloud
        $this->assertSame($payment->pluck('label')->all(), RestaurantTag::allCached()->slice(-22)->pluck('label')->all());
        $this->assertSame(['credit card', 'e-money', 'QR payment'], $payment->filter(fn (RestaurantTag $tag): bool => $tag->inFilter())->pluck('label')->values()->all());
        // Every method belongs to a kind, and the other way round
        $this->assertSame(array_keys(RestaurantTag::PAYMENT_METHODS), $payment->where('type', RestaurantTag::PAYMENT_KIND)->pluck('label')->values()->all());
        $this->assertSame([...array_merge(...array_values(RestaurantTag::PAYMENT_METHODS)), RestaurantTag::CASH_ONLY], $payment->where('type', RestaurantTag::PAYMENT)->pluck('label')->values()->all());
    }

    public function test_a_place_shows_its_payment_tags_in_their_own_row_and_not_with_the_other_tags(): void
    {
        // Attached in any order: the row goes kind after kind. The cards have a method, so "credit card" itself is
        // not shown; the e-money has none, so its kind is
        $place = $this->restaurant([], ['au PAY', 'e-money', 'ramen', 'VISA', 'credit card']);

        foreach (["/restaurants/details/{$place->id}", "/restaurant/details/{$place->id}"] as $url) {
            [$payment, $rest] = $this->details($url);
            $this->assertNotNull($payment, "$url has no payment row");
            $this->assertStringContainsString('overlay="Payment"', $payment);
            $this->assertMatchesRegularExpression('/data-tag="VISA".*data-tag="e-money".*data-tag="au PAY"/s', $payment);
            $this->assertStringNotContainsString('data-tag="credit card"', $payment);
            $this->assertStringContainsString('tagType20', $payment);
            $this->assertStringNotContainsString('data-tag="ramen"', $payment);
            $this->assertStringNotContainsString('Probably cash only.', $payment);
            // The main tag row keeps the other tags only
            $this->assertStringContainsString('data-tag="ramen"', $rest);
            $this->assertStringNotContainsString('data-tag="VISA"', $rest);
        }
        // A method is plain text everywhere (the filter has no such tag); a kind is a button in the details fragment
        // (it selects the tag in the filter) and plain text on the standalone page
        $this->assertStringContainsString('<span class="tag tagType20" data-tag="VISA"', $this->details("/restaurants/details/{$place->id}")[0] ?? '');
        $this->assertStringContainsString('<button type="button" class="tag tagType25" data-tag="e-money"', $this->details("/restaurants/details/{$place->id}")[0] ?? '');
        $this->assertStringContainsString('<span class="tag tagType25" data-tag="e-money"', $this->details("/restaurant/details/{$place->id}")[0] ?? '');
    }

    /** A payment tag that RestaurantTag::PAYMENT_METHODS does not list is not lost: it comes last in the row */
    public function test_a_payment_tag_of_no_kind_is_still_shown(): void
    {
        RestaurantTag::create(['label' => 'crypto', 'type' => RestaurantTag::PAYMENT, 'weight' => 0]);
        $place = $this->restaurant([], ['crypto', 'ramen', 'VISA']);

        [$payment, $rest] = $this->details("/restaurants/details/{$place->id}");
        $this->assertMatchesRegularExpression('/data-tag="VISA".*data-tag="crypto"/s', (string) $payment);
        $this->assertStringNotContainsString('data-tag="crypto"', $rest);
    }

    /** The tag RestaurantTag::CASH_ONLY is the record of a place looked up without finding a way to pay but cash */
    public function test_a_place_tagged_cash_only_says_it_is_probably_cash_only(): void
    {
        $place = $this->restaurant([], ['ramen', RestaurantTag::CASH_ONLY]);

        [$payment, $rest] = $this->details("/restaurants/details/{$place->id}");
        $this->assertNotNull($payment);
        $this->assertStringContainsString('Probably cash only.', $payment);
        // A sentence, not a tag: neither in the row nor among the other tags, and not in the tag cloud
        $this->assertStringNotContainsString('class="tag ', $payment);
        $this->assertStringContainsString('#warning"', $payment);
        $this->assertStringNotContainsString('data-tag="cash only"', $rest);
        $this->assertStringNotContainsString('data-tag="cash only"', (string) $this->get('/restaurants')->getContent());

        [$payment] = $this->details("/ja/restaurants/details/{$place->id}");
        $this->assertNotNull($payment);
        $this->assertStringContainsString('overlay="支払い方法"', $payment);
        $this->assertStringContainsString('おそらく現金のみ。', $payment);
    }

    /** A way to pay wins over the cash only tag: the two together are a mistake of the data */
    public function test_a_place_with_a_payment_method_is_not_cash_only(): void
    {
        $place = $this->restaurant([], ['ramen', RestaurantTag::CASH_ONLY, 'VISA']);

        [$payment] = $this->details("/restaurants/details/{$place->id}");
        $this->assertStringContainsString('data-tag="VISA"', (string) $payment);
        $this->assertStringNotContainsString('Probably cash only.', (string) $payment);
        $this->assertStringNotContainsString('data-tag="cash only"', (string) $payment);
    }

    /** No payment tag says nothing, not "cash only": nobody looked the place up */
    public function test_a_place_that_was_not_looked_up_has_no_payment_row(): void
    {
        $closed = $this->restaurant(['business_status' => 'CLOSED_PERMANENTLY'], ['ramen']);
        foreach (["/restaurants/details/{$closed->id}", "/restaurant/details/{$closed->id}"] as $url) {
            [$payment, $rest] = $this->details($url);
            $this->assertNull($payment, $url);
            $this->assertStringNotContainsString('Probably cash only.', $rest);
            $this->assertStringContainsString('data-tag="ramen"', $rest);
        }

        // Open, with a Tabelog page, but never looked up (a place added since, or one that opened again)
        $unknown = $this->restaurant(['tabelog_link' => 'https://tabelog.com/tokyo/A1303/A130301/13000000/'], ['ramen']);
        [$payment, $rest] = $this->details("/restaurants/details/{$unknown->id}");
        $this->assertNull($payment);
        $this->assertStringNotContainsString('Probably cash only.', $rest);

        // A closed place with a payment tag still shows it
        $tagged = $this->restaurant(['business_status' => 'CLOSED_TEMPORARILY'], ['ramen', 'VISA']);
        [$payment] = $this->details("/restaurants/details/{$tagged->id}");
        $this->assertNotNull($payment);
        $this->assertStringContainsString('data-tag="VISA"', $payment);
    }
}

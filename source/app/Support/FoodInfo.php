<?php

namespace App\Support;

use App\Models\RestaurantTag;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\Lang;
use Illuminate\Support\Str;

/**
 * The food page (/food, resources/views/food/main.blade.php): what each food tag is, for a visitor who does not
 * know the dish. The foods are the restaurant tags of three groups (the `type` column of restaurant_tags); the
 * tags about the service (smoking, English menu...) and the payment methods are not foods and have no entry.
 * The texts are in lang/<locale>/food.php, keyed by the label of the tag.
 */
final class FoodInfo
{
    /** The groups of tags that are foods, in the order of the page (the values of restaurant_tags.type) */
    public const GROUPS = [100, 80, 40];

    /**
     * The food tags, group by group, each group in the order of the tag filter.
     *
     * @return array<int, Collection<int, RestaurantTag>> group => its tags
     */
    public static function groups(): array
    {
        $tags = RestaurantTag::allCached();
        $groups = [];
        foreach (self::GROUPS as $group) {
            // (int): the column comes back as a string from some databases
            $groups[$group] = $tags->filter(fn (RestaurantTag $tag): bool => (int) $tag->type === $group)->values();
        }

        return $groups;
    }

    /**
     * The text of a food: in the language of the page when lang/<locale>/food.php has it, in English otherwise.
     *
     * @return array{text: string, lang: string}|null null: no text for this tag
     */
    public static function description(string $label): ?array
    {
        foreach (array_unique([LocaleUrl::current(), LocaleUrl::default()]) as $locale) {
            // fallback false: the texts of that language only (a string, the key itself, when it has no file)
            $texts = Lang::get('food', [], $locale, false);
            $text = is_array($texts) ? ($texts[$label] ?? null) : null;
            if (is_string($text) && $text !== '') {
                return ['text' => $text, 'lang' => $locale];
            }
        }

        return null;
    }

    /**
     * The languages the page is written in, for the search engines (x-indexing): English, and any other
     * language once it has its own lang/<locale>/food.php.
     *
     * @return list<string>
     */
    public static function languages(): array
    {
        return array_values(array_filter(
            LocaleUrl::locales(),
            fn (string $locale): bool => $locale === LocaleUrl::default() || is_array(Lang::get('food', [], $locale, false)),
        ));
    }

    /** The id of a food's section in the page, e.g. "food-japanese-curry": what its chip links to */
    public static function anchor(string $label): string
    {
        return 'food-'.Str::slug($label);
    }
}

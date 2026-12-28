<?php

namespace App\Support;

use Illuminate\Support\Facades\Lang;

/**
 * What the scores of a place mean: the scale of each score, in the language of the page.
 * The details show the scale of a score under its tile, and the list has the legend of its columns
 * (doc/21-score-scales.md). The words are in lang/<locale>/scores.php. The seeder editor reminds the English ones
 * next to its score fields (tools/freshness/lib/editor.js, where a test compares its copy with lang/en/scores.php).
 */
final class Scores
{
    /** The scores of a restaurant, in the order of the details: their name in the stylesheet (their colour) => their column */
    private const RESTAURANT = [
        'lunch' => 'score_lunch',
        'food' => 'score_food',
        'place' => 'score_place',
        'price' => 'score_price',
        'date' => 'score_date',
    ];

    /**
     * The scales of the five scores of a restaurant. `label` is the word of the tile and of the list header;
     * `levels` gives the word of each value from 0, so the last one is the highest score.
     *
     * @return array<string, array{column: string, label: string, title: string, levels: list<string>}>
     */
    public static function restaurant(): array
    {
        // The labels are sentences of lang/<locale>.json, shared with the header of the list
        $labels = ['lunch' => __('Lunch'), 'food' => __('Food'), 'place' => __('Place'), 'price' => __('Cost'), 'date' => __('Date')];
        $scales = [];
        foreach (self::RESTAURANT as $key => $column) {
            $title = Lang::get("scores.$key.title");
            $levels = Lang::get("scores.$key.levels");
            $scales[$key] = [
                'column' => $column,
                'label' => $labels[$key],
                'title' => is_string($title) ? $title : '',
                'levels' => is_array($levels) ? array_values(array_map(strval(...), $levels)) : [],
            ];
        }

        return $scales;
    }
}

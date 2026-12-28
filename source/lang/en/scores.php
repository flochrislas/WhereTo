<?php

/**
 * What the scores of a restaurant mean (App\Support\Scores, doc/21-score-scales.md): for each score, what it
 * measures and the word of each value from 0, so the last word is the highest score.
 * One entry per score and not one sentence per word in lang/<locale>.json: "decent" for a place and "decent" for a
 * date are not the same word in every language. lang/ja/scores.php has the same shape (a test compares them), and
 * the seeder editor keeps a copy of the words (tools/freshness/lib/editor.js, compared by a test of the tool).
 */
return [
    'lunch' => [
        'title' => 'Global score for enjoying the lunch',
        'levels' => ['horrible', 'meh...', 'good', 'great', 'excellent'],
    ],
    'food' => [
        'title' => 'How good is the food',
        'levels' => ['poor', 'good', 'delicious', 'divine'],
    ],
    'place' => [
        'title' => 'How nice is the place',
        'levels' => ['horrid', 'decent', 'very nice', 'fantastic'],
    ],
    'price' => [
        'title' => 'How appropriate feels the price',
        'levels' => ['overpriced', 'correct', 'great deal'],
    ],
    'date' => [
        'title' => 'How appropriate is it for a date',
        'levels' => ['bad', 'decent', 'great'],
    ],
];

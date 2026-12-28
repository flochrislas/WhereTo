<?php

namespace Database\Seeders;

use App\Models\RestaurantTag;
use Illuminate\Database\Seeder;

/**
 * A few tags of the restaurants, in the shape of the real seeder: a type in quotes, or a constant of the model.
 */
class RestaurantTagsTableSeeder extends Seeder
{
    public function run()
    {
        RestaurantTag::create([
            'label' => 'japanese',
            'type' => '80',
            'weight' => '300',
        ]);

        RestaurantTag::create([
            'label' => 'ramen',
            'type' => '100',
            'weight' => '1',
        ]);

        RestaurantTag::create([
            'label' => 'pizza',
            'type' => '100',
            'weight' => '1',
        ]);

        RestaurantTag::create([
            'label' => 'pasta',
            'type' => '100',
            'weight' => '1',
        ]);

        RestaurantTag::create([
            'label' => 'chef\'s table',
            'type' => '60',
            'weight' => '1',
        ]);

        RestaurantTag::create([
            'label' => 'credit card',
            'type' => RestaurantTag::PAYMENT_KIND,
            'weight' => 3,
        ]);

        RestaurantTag::create([
            'label' => 'VISA',
            'type' => RestaurantTag::PAYMENT,
            'weight' => 19,
        ]);
    }
}

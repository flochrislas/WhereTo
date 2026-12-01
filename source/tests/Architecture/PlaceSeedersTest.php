<?php

namespace Tests\Architecture;

use App\Models\Bar;
use App\Models\Karaoke;
use App\Models\Restaurant;
use App\Models\Store;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

/**
 * The place seeders: every place carries its id ('id' => 12, the first key of its block), and the database
 * takes it. The id is the number in the addresses of the place (/restaurant/details/12), which are shared,
 * saved and indexed, and the database is rebuilt from the seeders at every publication: a number given by the
 * position of the block would pass to another place as soon as a place is removed or added above it.
 */
class PlaceSeedersTest extends TestCase
{
    use RefreshDatabase;

    /** @var array<string, class-string<Restaurant|Store|Bar|Karaoke>> */
    private const SEEDERS = [
        'RestaurantsTableSeeder.php' => Restaurant::class,
        'StoresTableSeeder.php' => Store::class,
        'BarsTableSeeder.php' => Bar::class,
        'KaraokesTableSeeder.php' => Karaoke::class,
    ];

    /**
     * The ids written in a seeder, in the order of the file. (The blocks kept in comments have none.)
     *
     * @return list<int>
     */
    private function idsWrittenIn(string $file): array
    {
        preg_match_all("/^\s*'id' => (\d+),$/m", (string) file_get_contents(database_path('seeders/'.$file)), $found);

        return array_map(intval(...), $found[1]);
    }

    public function test_every_place_of_the_seeders_has_its_own_id(): void
    {
        foreach (array_keys(self::SEEDERS) as $file) {
            $ids = $this->idsWrittenIn($file);
            $this->assertNotEmpty($ids, $file.' has no id');
            $this->assertSame($ids, array_values(array_unique($ids)), $file.' gives the same id to two places');
            $this->assertGreaterThanOrEqual(1, min($ids), $file.': an id starts at 1');
        }
    }

    /**
     * A block without its id would take a number from the database, and show here as an id the file does not
     * have; an id the model ignored (not in $fillable) would show the same way.
     */
    public function test_the_seeded_places_have_the_ids_written_in_their_seeders(): void
    {
        $this->seed(DatabaseSeeder::class);

        foreach (self::SEEDERS as $file => $model) {
            $written = $this->idsWrittenIn($file);
            sort($written);
            $seeded = $model::query()->orderBy('id')->pluck('id')->all();
            $this->assertSame($written, $seeded, $file.': the ids of the seeded places are not the ids written in the file (a place without its id?)');
        }
    }

    /**
     * The record that keeps the id of a removed place from being given to a new one: it can be above every id
     * (the place with the highest one was removed), never below.
     */
    public function test_no_id_is_above_the_highest_id_given_of_its_seeder(): void
    {
        foreach (array_keys(self::SEEDERS) as $file) {
            $class = 'Database\\Seeders\\'.basename($file, '.php');
            $this->assertTrue(defined($class.'::HIGHEST_ID_GIVEN'), $file.' has no HIGHEST_ID_GIVEN constant');
            $this->assertLessThanOrEqual(constant($class.'::HIGHEST_ID_GIVEN'), max($this->idsWrittenIn($file)), $file.': a place has an id above HIGHEST_ID_GIVEN; raise the constant');
        }
    }

    public function test_the_address_of_a_place_carries_the_id_of_its_seeder(): void
    {
        $place = Restaurant::create(['id' => 4242, 'name' => 'Numbered', 'location' => 'Shibuya', 'type' => 'Ramen']);

        $this->assertSame(4242, $place->id);
        $this->assertStringEndsWith('/restaurant/details/4242', route('restaurants.details.single', $place));
    }
}

<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Collection;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Support\Facades\Cache;

class RestaurantTag extends Model
{
    /**
     * The type of the three kinds of payment (credit card, e-money, QR payment): the last tags of the tag cloud,
     * where a visitor picks one (doc/20-payment-methods.md)
     */
    public const PAYMENT_KIND = 25;

    /**
     * The type of the payment methods (VISA, Suica, PayPay...): too many for the tag cloud, which leaves them out.
     * The details of a place show them, in a row of their own
     */
    public const PAYMENT = 20;

    /**
     * The methods of each kind of payment, in the order the details show them. A place shows the methods it takes,
     * and the kind itself only when none of its methods is known
     *
     * @var array<string, list<string>>
     */
    public const PAYMENT_METHODS = [
        'credit card' => ['VISA', 'Mastercard', 'JCB', 'AMEX', 'Diners', 'UnionPay'],
        'e-money' => ['Suica', 'iD', 'QUICPay', 'Edy', 'nanaco', 'WAON'],
        'QR payment' => ['PayPay', 'au PAY', 'd-barai', 'Rakuten Pay', 'WeChat Pay', 'Alipay'],
    ];

    /**
     * The label of the payment tag of a restaurant that was looked up and takes nothing but cash, as far as is
     * known. Not shown as a tag: the details of the place say "Probably cash only." for it
     */
    public const CASH_ONLY = 'cash only';

    // Accessible fields for mass update/create (Model::create($data), used by the seeders)
    protected $fillable = [
        'label',
        'type',
        'weight',
    ];

    /** Is this tag about paying (a kind of payment or a method)? */
    public function isPayment(): bool
    {
        // (int): the column comes back as a string from some databases
        return in_array((int) $this->type, [self::PAYMENT_KIND, self::PAYMENT], true);
    }

    /** Is this tag offered in the tag cloud? Not the payment methods: the three kinds of payment stand for them */
    public function inFilter(): bool
    {
        return (int) $this->type !== self::PAYMENT;
    }

    /**
     * All the tags for the filter page, in tag cloud order (family, then importance, then newest), cached forever
     * (key 'all_restaurants_tags'; the seeder flushes the cache).
     *
     * @return Collection<int, RestaurantTag>
     */
    public static function allCached(): Collection
    {
        // The closure (reading the DB) only runs when the key is not cached yet
        return Cache::rememberForever('all_restaurants_tags', function () {
            return static::orderByDesc('type')->orderByDesc('weight')->orderByDesc('created_at')->get();
        });
    }

    /**
     * The restaurants that carry this tag (other side of Restaurant::tags()).
     *
     * @return BelongsToMany<Restaurant, $this>
     */
    public function restaurants(): BelongsToMany
    {
        return $this->belongsToMany(Restaurant::class);
    }
}

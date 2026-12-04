# Payment methods

In Japan many small restaurants still take cash only, and a visitor wants to know before sitting down. Since
December 2026 the restaurants carry the payment methods they accept as tags, read from Tabelog. Restaurants only:
the stores, bars and karaokes have none.

## The two types

Two types of restaurant tags are about paying (the PHP and the views use the constants of
`App\Models\RestaurantTag`, never the numbers):

- **25, the kinds of payment** (`PAYMENT_KIND`): `credit card`, `e-money`, `QR payment`. They are in the tag cloud,
  where a visitor picks one quickly.
- **20, the payment methods** (`PAYMENT`): the 18 brands (VISA, Suica, PayPay...). They are too many for the tag
  cloud, which leaves them out (`RestaurantTag::inFilter()`, in `restaurants/filter.blade.php`): they are shown in
  the details of a place only.

`RestaurantTag::PAYMENT_METHODS` says which methods belong to which kind.

| Type | What | Colour (`--tag-bg-NN`) |
|---|---|---|
| 100 | dishes | blue 1 |
| 80 | cuisines (countries) | green |
| 60 | features (smoking, English menu...) | purple |
| 40 | kinds of place | blue 2 |
| 25 | kinds of payment | deep amber |
| 20 | payment methods (not in the tag cloud) | gold |

The tag cloud is ordered by type, then weight, both descending (`RestaurantTag::allCached()`): the three kinds of
payment come last with no other change. Each payment tag has its own weight: the seeder creates all the tags in the
same second, so a tie on the weight would leave the order to `created_at`, which is no order at all.

The food page (`/food`) takes the types 100, 80 and 40 only (`App\Support\FoodInfo::GROUPS`): the payment tags are
not on it.

## The tags

| Label (English, as stored) | Tabelog word | Japanese label |
|---|---|---|
| credit card | カード可 | クレジットカード |
| e-money | 電子マネー可 | 電子マネー |
| QR payment | QRコード決済可 | QRコード決済 |
| VISA | VISA | VISA |
| Mastercard | Master | Mastercard |
| JCB | JCB | JCB |
| AMEX | AMEX | AMEX |
| Diners | Diners | Diners |
| UnionPay | UnionPay | 銀聯 |
| Suica | 交通系電子マネー（Suicaなど） | 交通系IC |
| iD | iD | iD |
| QUICPay | QUICPay | QUICPay |
| Edy | 楽天Edy | 楽天Edy |
| nanaco | nanaco | nanaco |
| WAON | WAON | WAON |
| PayPay | PayPay | PayPay |
| au PAY | au PAY | au PAY |
| d-barai | d払い | d払い |
| Rakuten Pay | 楽天ペイ | 楽天ペイ |
| WeChat Pay | WeChat Pay | WeChat Pay |
| Alipay | Alipay | Alipay |
| cash only | no kind accepted (refused, or not stated) | 現金のみ |

The Japanese labels are in `lang/ja/tags.php`, like every tag. The labels keep their case and spaces: the search,
the `?tags=` addresses and `whereto.js` compare them exactly (PostgreSQL is case-sensitive), as for `English menu`.
`VISA` was the feature tag `visa` (type 60) before: renamed everywhere, and no longer a tag of the filter. Its
credit card icon went to `credit card` (`config/tag_icons.php`). `e-money` (a card with contactless waves) and
`QR payment` (a QR code) have an icon written for them (doc 13); the methods have none.

## On the page of a place

`resources/views/restaurants/details.blade.php`, the details fragment and the standalone page alike (and so the
static export):

- the row of tags shows the tags that are not about paying (`Restaurant::otherTags()`);
- below it, a row titled "Payment" (`overlay="..."`, like "Main point") shows how to pay
  (`Restaurant::paymentTags()`): kind after kind (cards, e-money, QR payment), the methods the place takes. The tag
  of a kind is shown only when the place has it and none of its methods (Tabelog says "cards accepted" without a
  list): the methods say it already;
- a method is plain text (the filter has no such tag); a kind is the usual button that selects the tag in the
  filter, and plain text on the standalone page;
- a restaurant with the tag `cash only` (`RestaurantTag::CASH_ONLY`) and no way to pay shows the sentence
  **"Probably cash only."** instead, in the orange of the theme, after a warning sign (the symbol `warning` of the
  sprite of the tag icons). The tag is the record of a restaurant that was
  looked up and for which Tabelog accepts nothing: each kind is refused or, at worst, not stated (hence "probably":
  Kebab Cafe refuses cards and e-money and says nothing of QR payment; the 14 others refuse all three); it is of type 20, so not in the tag
  cloud, and it is never shown as a chip (`Restaurant::isProbablyCashOnly()`). With a way to pay next to it, the way
  to pay is shown and the sentence is not;
- a restaurant without any payment tag shows no row at all: nobody looked it up (a closed place, one without a
  Tabelog link, one added since), so nothing can be said.

Note that nothing styles the `overlay` attribute at present (the tooltip CSS went away in 2019): the title is in the
markup and translated, but not visible.

## Where the data comes from

The section 支払い方法 of the Tabelog page of each restaurant: カード可 / カード不可 and the brands, 電子マネー可 /
不可 and the kinds, QRコード決済可 / 不可 and the kinds. Read on 2026-12-03 for the 132 open restaurants with a
Tabelog link; the snapshot, one row per restaurant, is `doc/tabelog-payments.md`. The rules of the import:

- accepted (可) gives the tag of the family (`credit card`, `e-money`, `QR payment`) and one tag per brand or kind
  listed; "accepted" with no list gives the family tag alone;
- every tag the restaurant had stays, the owner's `VISA` included where Tabelog does not list VISA (Burger King, Taco
  Bell, Mos Burger, Choco Cro);
- a restaurant with a brand of a family also gets the tag of the family (Mos Burger and Choco Cro: `credit card`
  from their `VISA`, though Tabelog says カード不可);
- the new tags are added after the existing ones; the closed restaurants were left as they were, but for `credit card`
  added, before it, to the six that had the owner's `VISA`.

Result: 138 tag lists changed (117 open restaurants with a way to pay, the 15 with `cash only`, the six closed
ones with `VISA`); `credit card` 101, `e-money` 81, `QR payment` 94, `VISA` 90 open (+6 closed with the
owner's tag), Mastercard 86, JCB 90, AMEX 88, Diners 80, UnionPay 24, Suica 65, PayPay 75. Fifteen open restaurants
have none on Tabelog and carry `cash only` ("Probably cash only."). Toridon, open but with no Tabelog link, was never
looked up and shows no row.

**How far to trust it.** A page whose shop registered its own information (the 公式情報 badge, "Shop" in the
snapshot: 99 of the 132) is the shop's word. The others (33) are filled by Tabelog users and lag behind: six of them
list exactly "JCB、AMEX、Diners", which looks like an incomplete form rather than a shop that refuses VISA. Treat the
tags as a hint, and the owner's own knowledge (`VISA` on a place he visited) as better than Tabelog's.

## How to refresh

A restaurant that is added, or that opens again, has no payment tag and so no Payment row until someone looks it
up: give it its tags, or `cash only` when Tabelog names no way to pay.

An address shared before these tags, with `?tags=visa`, selects `credit card` in the filter (`restoreState()` in
`whereto.js`): the brands are not in the tag cloud any more.

One side effect, by address only (the page offers "all" and "any"): the search `op=ORNOT` (a tag outside the list)
now counts the payment tags, hidden or not, as tags outside the list.

1. Read the 支払い方法 of the Tabelog page of the open restaurants again and update `doc/tabelog-payments.md`
   (the date at the top, one row per restaurant).
2. Change the `attachTags` line of each restaurant whose methods changed in
   `database/seeders/RestaurantsTableSeeder.php`, by hand or with the editor of `tools/freshness` (`npm run edit`),
   following the rules above. A label that is not in `RestaurantTagsTableSeeder.php` is dropped silently by
   `attachTags()`: use the labels of the table exactly.
3. A new method (another brand, another QR app): a tag of type `RestaurantTag::PAYMENT` in
   `RestaurantTagsTableSeeder.php` with a weight that keeps the order, its label under its kind in
   `RestaurantTag::PAYMENT_METHODS` (a test compares the two), its Japanese label in `lang/ja/tags.php` (a
   test fails without it), and a row in the table above.
4. `php artisan db:seed` (it flushes the caches), then `php artisan test`.

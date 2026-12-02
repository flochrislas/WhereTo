# The type of a place: free text, or one of its tags?

An open question, written down in December 2026 to be picked up later. **Nothing is decided.** Only a tidying of
the current values was done (section 2); the proposals of section 5 are not applied.

## 1. The question

Each restaurant, store and bar has a `type`: the word in blue under its name in the list ("Ramen", "Glasses",
"British Pub"), also shown in the details and used by the lunch suggestion ("How about a nice ramen restaurant").
Karaokes have none. It is free text, typed in the seeder.

On the Japanese pages the list and the details show it in English. Tags, on the other hand, are a closed list:
each has a Japanese label (`lang/ja/tags.php`, checked by `TranslationCoverageTest`) and often an icon (doc 13).

So: should the type be **one of the tags of the place**, and no longer a text of its own?

## 2. Where the data stands (after the tidying of December 2026)

| Kind | Places | Different types | Type is the label of a tag | ...and the place carries that tag | Types that are not tags |
|---|---|---|---|---|---|
| Restaurants | 238 | 63 | 190 | 180 | 28 |
| Stores | 48 | 14 | 41 | 41 | 5 |
| Bars | 15 | 7 | 3 | 3 | 6 |

(The comparison ignores the capitals: the type "Ramen" is the tag `ramen`.)

The tidying, which changed the text only and lost no information:

- every word of a type starts with a capital ("Japanese Curry", "Cafe Bar", "Used Electronics");
- the spelling variants are one value each (Japanese curry / Japanese Curry, Indian curry / Indian Curry);
- "Bar cafe" became "Cafe Bar", "Family restaurant" became "Family", "Guykatsu" became "Gyukatsu" (and the name of
  the place, Gyukatsu Motomura);
- six places typed "Curry" that serve Japanese curry are "Japanese Curry" (Murugi, Paku Mori, Curry House Chili
  Tiri, Curry Kailas, Moyan, C.C. Curry Shop).

A detail that matters for the question: **the restaurant types are already translated.** `lang/ja/tags.php`
holds a Japanese word for every restaurant type (the lunch suggestion needs it, and the test requires it), but
the list and the details do not use it. Showing them there is a small change that needs no decision on the
tags (section 6). The store and bar types are only translated when the word is also a tag.

## 3. What the tag would bring

- **Japanese everywhere, with one list to maintain** instead of two (the tags, and the types that are not tags).
- **No spelling variants**: the value has to be an existing tag.
- **The icon** of the tag could be shown with the type in the list.
- **The list and the filter say the same thing.** Today a place typed "Tsukemen" is found by no tag of that name.

## 4. What it would cost

- **A decision for each of the 39 types that are not tags** (section 5): a new tag, an existing one, or another word.
- **More chips in the filter.** A tag carried by one place (wonton, cuban) adds to the cloud for little use, so
  the rare types tend to be merged into a wider tag, **which loses information**: "Nepalese" becomes "indian",
  "Tea Salon" becomes "cafe". This is the real price, and the reason the question is open.
- **A rule to choose the main tag.** A place has several tags and the list shows one word. The simplest: keep
  the `type` key in the seeder, and require its value to be one of the tags of the place (a test, and a
  dropdown instead of a text field in the seeder editor, doc 11).

Not considered: dropping the single type and showing all the tags in the list. The row has room for one word,
and the main type says what the tags alone do not rank.

## 5. The 39 types that are not tags, with a first proposal

A proposal to argue with, not a plan. "New tag" adds a chip to the filter; "use" replaces the type by an
existing tag.

### Restaurants (28)

| Type | Places | Proposal | Loses information? |
|---|---|---|---|
| Abura Soba | Kasugatei | new tag `abura soba` | no |
| Mazesoba | Mazesoba Shichi | use the new `abura soba` | a little |
| Tsukemen | Yasube | new tag `tsukemen` | no |
| Wonton | Kiraku | use `ramen` | yes |
| Pub | The Dubliners, Kirin City (2), Ottotto | new tag `pub` | no |
| Family | Gusto, Jonathan's | new tag `family` | no |
| Cafe Bar | R, Gabulicious, Pointo Ten, Libero Carta, Vandalism | use `cafe` | yes (the bar) |
| Cafe Restaurant | Le Sun Palm, Grandma's Georges | use `cafe` | a little |
| Tea Salon | Kenyan | use `cafe` | yes |
| Lounge | Suzu Cafe, and people, Nanpeidai Lounge | use `cafe` | yes |
| Bar Restaurant | Fields, The Rally Table | use `western` | yes |
| Western Japanese | Usagi | use `western` | a little |
| Beef | Shoutaian | use `meat` | a little |
| Protein | Kinniku shokudo | use `meat` | yes |
| Steak House | Queens Steak & Burger | use `meat` | a little |
| Gyukatsu | Gyukatsu Motomura | use `katsu` | a little |
| Fried Chicken To Go | Kin no torikara | use `karaage` | no (it has the tag `to-go`) |
| Burritos | Hideout | use `burrito` | no |
| Pizzeria | Cona, Standing pizza bar Cona | use `pizza` | no |
| Teppan | Teppan kitchen | use `teppanyaki` | no |
| Indian Curry | Avatar, Nataraj, Asian Spice King, Tandoor | use `indian` | no (they have the tag `curry`) |
| Nepalese | Kantipur | use `indian` | yes |
| Japanese Fast-Food | Matsuya, Fujisoba (2) | use `fast food` | a little |
| Vegetarian | Nagi Shokudo | use `vegetarian friendly` | no |
| Ethnic | Bahama kitchen, Yinega | Yinega: `african`; Bahama kitchen: `curry` | to check, place by place |
| Exotic | Los barbados, Spice Magic | `curry`, unless a better word is known | to check, place by place |
| Cuban | Habana Cafe | use `sandwich` | yes |
| xxxxx | Ballo ballo | a placeholder: give it a real type (`pasta`?) | no |

### Stores (5)

| Type | Places | Proposal | Loses information? |
|---|---|---|---|
| 100yen Shop | Daiso, Can Do | use `100yen` | no |
| Airsoft Guns | Western Arms | use `airsoft` | no |
| Creative Gifts | Tokyu Hands | use `gifts` | a little |
| Used Electronics | Janpara (2) | use `electronics` | yes (used) |
| World Liquor | Yamaya | use `drinks` | a little |

### Bars (6)

| Type | Places | Proposal | Loses information? |
|---|---|---|---|
| Bar | Coins bar, Start bar, Rock no cocoro | new tag `bar` | no |
| British Pub | Hub (4), Hobgoblin | use `pub` | yes (British) |
| Irish Pub | The Dubliners | use `pub` | yes (Irish) |
| Jazz Bar | Pres | use `jazz` | no |
| Music Bar | JBS | use `music` | no |
| Standing Bar | Tatsu Ichi | use `standing` | no |

Where a merge loses too much, the other way is a new tag for the exact word, at the price of a chip for one or
two places.

## 6. The ways forward

| Way | What it is | Japanese types | Data to decide |
|---|---|---|---|
| A. Keep the free text, translate it | the list and the details show the translation that `tags.php` already has; ten words to add for the stores and bars | yes | none |
| B. The type is one of the place's tags | section 3 and 4; the 39 values decided first | yes | 39 values, 10 places |
| C. A, then B later | A does not get in the way of B: the same translation file serves both | yes | none now |

A alone answers the complaint that started this (English types on the Japanese pages), and keeps every word as
it is. B is the cleaner model, and costs the decisions of section 5.

## 7. To settle before B, whatever is decided in section 5

- **10 restaurants have a type that is a tag, without carrying that tag**: Il Ritrovo, Acceso, Tapas & Tapas
  (italian); Katsuya, Toridon (katsu); Cafe Flamingo (bar); Pizza&Italian Leo (grill); Smokehouse (meat);
  Flunky Parlor (western); Curry Udon Senkichi (japanese curry). The tag is to add, or the type to change.
- **16 words written in the `attachTags` of restaurants are not tags, and are silently ignored today**: abura
  soba, all-you-can-eat, dumplings, katsudon, maze soba, noodle, pub, salad, salad buffet, sandwiches, tacos,
  tantanmen, tonkatsu, tsukemen, udon, wantanmen. Some are variants of real tags (`noodle`/`noodles`,
  `dumplings`/`dumpling`, `sandwiches`/`sandwich`, `all-you-can-eat`/`all you can eat`), three would exist with
  the new tags of section 5, the others need their own decision. This is a defect of the data on its own: a
  test could refuse a word that is not a tag, with or without B.
- **Near-duplicates left by the tidying**: "Pizza" and "Pizzeria", "Western" and "Western Japanese".
- **`restaurant_types`**, a table with one row (`ramen`) that nothing reads for the list: to remove or to use.

## 8. If B is chosen: what to build

1. The data: the decisions of section 5, the new tags with their Japanese labels (and icons, if wanted), the
   points of section 7.
2. A test: the type of a place is one of its tags. The reader of the seeder tool refuses the same.
3. The seeder editor: the type as a choice among the tags of the place.
4. The views: the list, the details and the lunch suggestion show the label of the tag in the language of the
   page (`tag_label()`), with or without its icon.
5. The stand-alone export and its search (`whereto-local.js`): the type is in the exported data; check the
   parity tests.

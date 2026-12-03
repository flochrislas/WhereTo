<?php

/**
 * The food page (/food): what each food tag is, for a visitor who has never met it.
 * One entry per restaurant tag of a food group (the cuisines, the kinds of place, the dishes: App\Support\FoodInfo),
 * keyed by the label of the tag as the seeder writes it. tests/Feature/FoodInfoTest.php fails when a food tag has
 * no entry here, or an entry has no tag any more.
 * English only for now: a lang/ja/food.php with the same keys would be used on the Japanese page, entry by entry.
 */
return [
    // ---- Cuisines ----
    'japanese' => 'The home team. Rice, miso soup, fish, noodles, things grilled, fried or simmered, and a real talent for making a simple lunch look like it was arranged by a designer. If you are not sure what to eat, you can hardly go wrong here.',
    'western' => 'In Japan, "western" food (yoshoku) is its own thing: dishes that came from Europe or America a century ago and never went back. Hamburg steak, omurice, curry rice, gratin, fried shrimp. Your grandmother would not recognise any of it, but she would probably ask for seconds.',
    'italian' => 'Pasta and pizza, mostly, and Tokyo is surprisingly good at both. Lunch sets often come with a small salad and a drink. Expect a few local twists, like cod roe or seaweed on your spaghetti. It works, I promise.',
    'indian' => 'Curry with a naan the size of a pillow, often with free refills of it. Many of these places are actually run by Nepalese cooks, and nobody complains. Usually a great deal at lunch, and you choose how spicy you want to suffer.',
    'thai' => 'Gapao, green curry, pad thai, tom yum. Sweet, sour, salty and spicy all at once. The heat is usually turned down for local tastes, so ask for more if you came for the tears.',
    'chinese' => 'The Japanese take on Chinese food: fried rice, gyoza, mapo tofu, sweet and sour pork, noodles in every form. Big plates, fast service, and lunch sets that could feed a small family.',
    'french' => 'Bistro food: quiche, galettes, a plate of the day with a sauce somebody spent the morning on. Less formal than you fear, at lunch at least, and usually good value compared to dinner.',
    'american' => 'Burgers, ribs, big sandwiches, fries by the bucket. The portions are the closest you will get to "American size" in Tokyo, which is still not quite American size.',
    'turk' => 'Kebab, in a wrap, in a pita or on rice, cut from a big spinning tower of meat. Cheap, quick and filling. Often sold from a small window by a very cheerful man.',
    'mexican' => 'Tacos, burritos, nachos, and Japan\'s own invention: taco rice. Not always the real thing, but there are a few serious places, and anything is better with enough salsa.',
    'spanish' => 'Paella, tapas, cured ham. More of an evening thing, but some places do a good lunch, usually a paella or a plate of the day. A glass of wine at noon is between you and your boss.',
    'vietnamese' => 'Pho (rice noodle soup), banh mi (the best sandwich idea France and Vietnam ever had together), fresh spring rolls. Light, full of herbs, and a good choice when yesterday was ramen and tomorrow will be too.',
    'indonesian' => 'Nasi goreng (fried rice), mie goreng (fried noodles), satay skewers with peanut sauce. Sweet and spicy, with a fried egg on top of most things, which is never a bad idea.',
    'african' => 'Rare in Tokyo, so worth a detour: stews, couscous, grilled meats, spices you do not meet every day. Portions are generous and the owners usually have time for a chat.',

    // ---- Kinds of place ----
    'fast food' => 'You know the idea: order at the counter or at a ticket machine, eat in ten minutes, leave. The Japanese chains (beef bowls, soba, curry) are cheap, quick and honestly better than they have any right to be.',
    'cafe' => 'More than coffee: most cafes serve a real lunch, like pasta, curry, a rice plate or sandwiches. Nice when you want to sit somewhere comfortable and not be pushed out after fifteen minutes. The price of the coffee pays for the chair.',
    'bar' => 'A bar that also feeds you at lunch time. Usually a short menu, a relaxed mood, and the strange feeling of eating curry in front of two hundred bottles of whisky.',
    'teishoku' => 'A set meal on a tray: one main dish (grilled fish, fried chicken, pork cutlet...), rice, miso soup, pickles, and often a small side. This is how Japan actually eats lunch. Balanced, filling and rarely expensive. Rice refills are often free.',
    'izakaya' => 'The Japanese pub: small dishes to share, lots of drinks, loud happy people. At night, that is. At lunch many izakaya turn into quiet restaurants with very good-value set meals, to bring in people who will come back in the evening.',
    'bakery' => 'Bread, sandwiches and pastries, to take away or eat in. Japanese bakeries love soft, slightly sweet bread and creative fillings: curry bread, melon bread (no melon inside), sausage rolls, and yakisoba in a bun. Yes, noodles in bread. Try it once.',

    // ---- Dishes ----
    'japanese curry' => 'Nothing like Indian curry: a thick, brown, mild and slightly sweet sauce over rice, often with a fried pork cutlet on top. Pure comfort food, eaten with a spoon. You choose the amount of rice and the spice level, and you will regret both choices in the best way.',
    'ramen' => 'Wheat noodles in a hot broth, topped with slices of pork, a soft egg, green onions and whatever the chef believes in. The broth is the whole point: pork bone, soy sauce, miso or salt. You usually buy a ticket at a machine first. Slurping is not rude, it is encouraged.',
    'burger' => 'The good kind: a thick patty, a real bun, eaten with both hands and a pile of napkins. Tokyo has a serious gourmet burger scene. Often comes with fries, costs more than a ramen, and is worth it now and then.',
    'pizza' => 'Mostly Neapolitan style, baked in a wood-fired oven by people who trained hard for it. Tokyo pizza is honestly among the best outside Italy. There are also toppings with corn and mayonnaise, about which we will say nothing.',
    'pasta' => 'Italian classics and Japanese inventions side by side: carbonara next to spaghetti with cod roe, soy sauce and mushrooms, or the ketchup-based "Napolitan" that no one in Naples has ever heard of. Lunch sets with salad and a drink are common.',
    'curry' => 'Any curry: Japanese, Indian, Thai, or the house\'s own idea of it. If you are not sure which one you are getting, look at the bread: naan means Indian, rice and a spoon means Japanese, coconut smell means Thai.',
    'sushi' => 'Raw fish on vinegared rice, but you knew that. At lunch, a set of eight to ten pieces with miso soup is a very good deal. Conveyor belt places are fun and cheap; counter places are better and still affordable at noon. Go easy on the soy sauce: dip the fish, not the rice.',
    'gapao' => 'Thai stir-fry of minced chicken or pork with holy basil and chili, served on rice with a fried egg on top. Break the yolk, mix everything, be happy. One of the most popular lunch plates in Tokyo, for good reasons.',
    'omurice' => 'An omelette wrapped around, or laid over, ketchup fried rice. Sounds like something a kid invented, tastes much better than it sounds. The fancy version has a soft omelette that opens like a flower when cut. People film it. You will too.',
    'tenpura' => 'Shrimp, fish and vegetables in a light, crispy batter, fried just long enough. Served on rice with a sweet sauce (tendon), or on the side with a dipping sauce or salt. Good tempura is not greasy at all, which feels like a magic trick.',
    'soba' => 'Thin buckwheat noodles, served cold with a dipping sauce or hot in a broth. Lighter than ramen, and a little more grown-up. At the end, they may bring you the hot water the noodles were cooked in, to pour into your leftover sauce and drink. It is a thing, and it is nice.',
    'noodles' => 'The big family: ramen, soba, udon (the thick white ones), and all their cousins, in soup, dipped or stir-fried. If a place has this tag, noodles are what it does. Slurp freely.',
    'okonomiyaki' => 'A thick savoury pancake of cabbage, batter and whatever you like (pork, squid, cheese...), grilled on a hot plate and covered with a sweet brown sauce, mayonnaise and dancing fish flakes. Sometimes you cook it yourself at the table. Messy, fun, very filling.',
    'hamburg' => 'Not a burger: a Japanese hamburg steak is a juicy patty of minced meat served on a hot plate with a sauce, and rice instead of a bun. Somewhere between a steak and a meatball, and softer than both. A classic of "western" Japanese food.',
    'grill' => 'Meat or fish cooked over a flame or on a hot plate, with not much to hide behind. Simple and honest. Usually comes with rice, salad and soup at lunch.',
    'karaage' => 'Japanese fried chicken: bite-sized pieces of thigh, marinated in soy sauce, ginger and garlic, then fried until crunchy outside and juicy inside. Served with rice and cabbage, and a slice of lemon that starts arguments about whether to squeeze it over everyone\'s share.',
    'green curry' => 'The Thai one: coconut milk, green chilies, chicken, eggplant and basil, over rice. Looks gentle, creamy and friendly. It is not always friendly. Keep your drink close.',
    'crepe' => 'Thin French pancakes. In Tokyo, usually the sweet kind, rolled into a cone and filled with cream, fruit, ice cream, or a whole slice of cheesecake, because why not. More of a dessert than a lunch, but nobody is watching.',
    'galette' => 'The savoury cousin of the crepe, from Brittany: a thin buckwheat pancake folded around ham, cheese and an egg, or fancier fillings. Light, crispy on the edges, and traditionally washed down with cider.',
    'quiche' => 'A French savoury tart filled with eggs, cream and things like bacon, spinach or mushrooms. Served by the slice with a salad. A light lunch, the kind that leaves room for dessert, which is probably the plan.',
    'croque-monsieur' => 'The French toasted ham and cheese sandwich, with more cheese melted on top, and sometimes a white sauce to make sure. Put a fried egg on it and it becomes a croque-madame. Not diet food, and proud of it.',
    'sandwich' => 'From the famous convenience store egg sandwich to big stuffed ones in real bread. Japan also has the fruit sandwich (strawberries and whipped cream in white bread) and the katsu sando (a pork cutlet between two slices), both worth trying at least once.',
    'gyoza' => 'Japanese dumplings filled with pork, cabbage and garlic, fried on one side so they are crispy below and soft above. Dipped in soy sauce, vinegar and chili oil, mixed to your taste. Six is a side dish, twelve is a lunch, and nobody ever stops at six.',
    'dumpling' => 'Little parcels of dough with a filling, steamed, boiled or fried. Chinese style here, mostly: soup dumplings that burn your tongue if you are impatient (everyone is impatient), shumai, wontons. Order several kinds and share.',
    'katsu' => 'A cutlet, usually pork, coated in breadcrumbs and deep-fried until golden. Served with a mountain of shredded cabbage (often refillable), rice, miso soup and a thick sweet sauce. Crunchy, juicy, and exactly what you need on a bad day.',
    'katsudon' => 'A bowl of rice topped with a pork cutlet that was simmered with egg and onions in a sweet and salty sauce. Usually cheap, fast, and very filling.',
    'yakitori' => 'Chicken on skewers, grilled over charcoal: thigh, meatballs, skin, wings, and parts you did not know were edible. You choose salt or sweet soy sauce. More of an evening thing with a beer, but at lunch you can get it on a bowl of rice.',
    'kushiage' => 'Meat, fish and vegetables on skewers, breaded and deep-fried. Also called kushikatsu. You dip them in a shared pot of sauce, and there is one sacred rule: no double dipping. Break it and the whole room will know.',
    'yakiniku' => 'Japanese barbecue: you grill small slices of beef and pork yourself on a grill built into the table. Expensive at night, a real bargain at lunch, when sets come with rice, soup and kimchi. You will smell like it all afternoon. Worth it.',
    'sukiyaki' => 'Thin slices of beef simmered at the table in a sweet soy sauce with tofu, vegetables and noodles, then dipped in raw beaten egg before eating. Yes, raw egg. It is safe here, and it makes everything silky. A treat, not an everyday lunch.',
    'shabushabu' => 'A hot pot where you swish very thin slices of meat in boiling broth for a few seconds ("shabu shabu" is the sound it makes), then dip them in a citrus or sesame sauce. Light, healthy-ish, and you do the cooking, so no complaints to the chef.',
    'taco rice' => 'Born in Okinawa near the American bases: taco filling (spiced minced meat, lettuce, tomato, cheese, salsa) served on a plate of rice instead of in a shell. It should not work. It works very well.',
    'teppanyaki' => 'Food cooked on a big iron hot plate, often right in front of you: steak, seafood, vegetables, fried rice. Simple cooking where the ingredients do the talking. Fancy at night, much friendlier to your wallet at lunch.',
    'meat' => 'For the days when a salad will not do. Places with this tag are about meat first: steak, roast beef bowls, grilled pork, big portions. Vegetables may appear on the plate, mostly as decoration.',
    'desert' => 'Something sweet to finish, or to replace lunch altogether (no judgement). Parfaits as tall as your forearm, fluffy pancakes, cakes, matcha everything. Places with this tag take their sweets seriously.',
    'hotdog' => 'A sausage in a bun, nothing to explain. The good places use proper sausages and real bread, and pile things on top. A quick and cheap bite when you have no time, or no patience.',
    'falafel' => 'Fried balls of ground chickpeas and herbs, from the Middle East, usually stuffed into a pita with salad, pickles and sesame sauce. Crunchy, filling and, as a bonus, vegetarian. Hard to find in Tokyo, so enjoy it when you do.',
    'kebab' => 'Slices of meat cut from a big rotating spit, served in a wrap or a pita with salad and sauce, or on rice. You choose the sauce: mild, hot, or the mix, which is always the right answer.',
    'burrito' => 'A big flour tortilla rolled around rice, beans, meat, salsa, cheese and guacamole. A whole meal you can hold in one hand, at least for the first three bites. After that, good luck.',
    'tonkotsu' => 'A ramen broth made by boiling pork bones for many hours, until it turns white, creamy and very rich. The style comes from Fukuoka, in the south. Thin straight noodles, and you can order a refill of noodles (kaedama) to finish your soup. Not light, not sorry.',
    'miso' => 'Fermented soybean paste, one of the big flavours of Japan: salty, deep and warming. Here it mostly means miso ramen, a rich broth from the cold north, often with corn and butter on top. Perfect in winter, still very good in August.',
    'tsukemen' => 'Ramen in two bowls: cold or warm noodles on one side, a thick and strong soup on the other. You dip the noodles in the soup, a few at a time, and slurp. The noodles are thicker than usual, and many shops give you a large portion for the same price. When the noodles are gone, you can ask for hot broth (soup-wari) to thin what is left and drink it.',
    'organic' => 'Ingredients grown without chemicals, cooked simply. Lots of vegetables, brown rice, small healthy dishes on a tray. You will leave feeling like a better person, at least until dinner.',
];

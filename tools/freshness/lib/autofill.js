// The autofill of the seeder editor (edit.js): what the Google Maps link and the Tabelog link of a
// place say about it, as suggestions for the fields of its form. The page decides what to fill
// (the empty fields only). No Google API call: the name, the coordinates and the id of the place are
// in the link itself. A place without a Tabelog link is searched on Tabelog by its name.
// See doc/11-data-freshness.md, section 9.

import { fetchTabelogPage, searchTabelog, tabelogJapaneseLink, tabelogPageInfo, tabelogStatus, withoutBranch, structuredData, decodeEntities } from './tabelog.js';
import { hasJapanese, distanceMetres } from './classify.js';

const TIMEOUT_MS = 30_000;

// The hosts of a full Google Maps link, and those of the short links of its Share button.
const GOOGLE_HOST = /^(?:www\.|maps\.)?google\.(?:com|com?\.[a-z]{2}|[a-z]{2,3})$/;
// A short link: maps.app.goo.gl/<code>, or the older goo.gl/maps/<code> (goo.gl shortened any address).
const isShortLink = (url) => url.protocol === 'https:' && (url.hostname === 'maps.app.goo.gl' || (url.hostname === 'goo.gl' && url.pathname.startsWith('/maps/')));
const MAX_REDIRECTS = 5;

function parseUrl(link) {
    try {
        return new URL(link);
    } catch {
        return null;
    }
}

// The slug of /maps/place/<slug>/ when it is not the name of a place: the coordinates of a dropped
// pin (35°39'31.0"N 139°41'54.0"E, or 35.65,139.69), or an address (a comma and a number:
// "2 Chome-8-8 Dogenzaka, Shibuya, Tokyo").
const notAName = (slug) => /^-?\d+(?:\.\d+)?[°,]/.test(slug) || (slug.includes(',') && /\d/.test(slug));

// A link as Google writes its data part: a link copied through another program may have its "!"
// and ":" encoded. The pins and the ids are both read in that text, so they are those of one place.
const dataOf = (link) => link.replace(/%21/g, '!').replace(/%3a/gi, ':');
const pinsOf = (data) => [...data.matchAll(/!3d(-?\d+(?:\.\d+)?)!4d(-?\d+(?:\.\d+)?)/g)];

// { name, lat, lon, pin, address } from a full Google Maps link (each null when the link does not say
// it; address: the slug when it names coordinates or an address instead of a place), or
// null when the link is not one. The coordinates are those of the pin (!3d…!4d…, the last pair: a
// link opened from a search carries the pins of the search first; pin: true), else those of the view
// (@lat,lon; pin: false: the map may have been moved away from the place). Only the link of a place
// gives coordinates: those of a search or of a route are other places, or where the screen was.
export function parseGoogleMapsLink(link) {
    const url = parseUrl(link);
    if (!url || !GOOGLE_HOST.test(url.hostname) || !url.pathname.startsWith('/maps')) return null;
    let name = null;
    let address = null;
    const slug = url.pathname.match(/^\/maps\/place\/([^/@]+)/)?.[1];
    if (slug) {
        try {
            name = decodeURIComponent(slug.replace(/\+/g, ' ')).replace(/\s+/gu, ' ').trim() || null;
            if (name && notAName(name)) [name, address] = [null, name];
        } catch {
            // a cut link: no name
        }
    }
    const pins = pinsOf(dataOf(link));
    const view = url.pathname.match(/@(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/);
    const found = url.pathname.startsWith('/maps/place/') ? pins.at(-1) ?? view : null;
    const [lat, lon] = found ? [Number(found[1]), Number(found[2])] : [null, null];
    return { name, lat, lon, pin: pins.length > 0 && found !== null, address };
}

// The Google place id (ChIJ…) of the place of a full Google Maps link, or null when the link has
// none. The link names its place by two numbers (!1s0x60188ca9415924a3:0xb1f01b371af5fcc4), and the
// place id is those two numbers in base64: no request, no key. Google does not document it, so
// `check` stays the judge: it asks Google about the id, and says when Google no longer knows it.
// A link opened from a search names the places of the search too: ours is the one of the last pin.
// An old link has only the second number (!1s0x0:0x…): no id can be made of it.
export function googlePlaceId(link) {
    const url = parseUrl(link);
    if (!url || !GOOGLE_HOST.test(url.hostname) || !url.pathname.startsWith('/maps/place/')) return null;
    const data = dataOf(link);
    // The numbers of a place come before its pin, after the pin of the place before it.
    const pins = pinsOf(data);
    const from = pins.length > 1 ? pins.at(-2).index + pins.at(-2)[0].length : 0;
    const id = [...data.slice(from, pins.at(-1)?.index ?? data.length).matchAll(/!1s(0x[0-9a-f]{1,16}):(0x[0-9a-f]{1,16})(?=[!?&#]|$)/gi)].at(-1);
    if (!id) return null;
    const [first, second] = [BigInt(id[1]), BigInt(id[2])];
    if (first === 0n || second === 0n) return null;
    const bytes = Buffer.alloc(20);
    bytes.set([0x0a, 0x12, 0x09]);
    bytes.writeBigUInt64LE(first, 3);
    bytes[11] = 0x11;
    bytes.writeBigUInt64LE(second, 12);
    return bytes.toString('base64url');
}

// The full link a short Google Maps link leads to. The redirections are followed here, one by one,
// and only to another short link or to Google (the link shared by the phone app goes through
// maps.google.com?q=…): any other address is never fetched (a short link can point anywhere, this
// machine's network included).
export async function expandGoogleMapsLink(link, { fetch = globalThis.fetch } = {}) {
    let url = parseUrl(link);
    if (!url || !isShortLink(url)) return link;
    for (let hop = 0; hop < MAX_REDIRECTS; hop++) {
        let response;
        try {
            response = await fetch(url.href, { redirect: 'manual', signal: AbortSignal.timeout(TIMEOUT_MS) });
        } catch (e) {
            throw new Error(`Google Maps: ${e.cause?.message ?? e.message}`);
        }
        await response.body?.cancel(); // only the headers are read
        const location = response.status >= 300 && response.status < 400 ? response.headers.get('location') : null;
        const next = location ? (URL.canParse(location, url) ? new URL(location, url) : null) : null;
        if (!next) break;
        if (parseGoogleMapsLink(next.href)) return next.href;
        if (!isShortLink(next) && !(next.protocol === 'https:' && GOOGLE_HOST.test(next.hostname))) break;
        url = next;
    }
    throw new Error('Google Maps: the short link does not lead to a place');
}

// The towns of Shibuya ward as Tabelog writes them, and the `location` the seeders use for them
// (the one most places of the town have). 渋谷 itself is told by its block number: "Shibuya, 1Chome".
const TOWNS = {
    道玄坂: 'Shibuya, Dogenzaka', 宇田川町: 'Shibuya, Udagawa', 桜丘町: 'Shibuya, Sakuragaoka', 神南: 'Shibuya, Jinnan',
    猿楽町: 'Shibuya, Sarugaku', 鶯谷町: 'Shibuya, Uguisudani', 円山町: 'Shibuya, Maruyama', 鉢山町: 'Shibuya, Hachiyama',
    東: 'Shibuya, Higashi', 神泉町: 'Shibuya, Shinsen', 南平台町: 'Shibuya, Nanpeidai', 松濤: 'Shibuya, Shoto',
    神山町: 'Shibuya, Kamiyama', 神宮前: 'Harajuku', 代官山町: 'Daikanyama', 恵比寿: 'Ebisu', 恵比寿西: 'Ebisu', 恵比寿南: 'Ebisu',
};
const toAscii = (text) => text.replace(/[０-９]/g, (d) => String.fromCharCode(d.charCodeAt(0) - 0xfee0));

// "Shibuya, Dogenzaka" from the address of the structured data ({ addressLocality: '渋谷区',
// streetAddress: '道玄坂2-8-8' }), or null for another ward or a town the table does not know.
export function locationOf(address) {
    if (address?.addressLocality !== '渋谷区' || typeof address.streetAddress !== 'string') return null;
    const street = toAscii(address.streetAddress.trim());
    const town = street.match(/^[^\d\s-]+/u)?.[0];
    if (town === '渋谷') {
        const block = street.match(/^渋谷(\d)/)?.[1];
        return block ? `Shibuya, ${block}Chome` : null;
    }
    return Object.hasOwn(TOWNS, town) ? TOWNS[town] : null;
}

// The first cuisine of Tabelog's list ("ラーメン、つけ麺") and the `type` the seeders use for it.
const CUISINES = {
    ラーメン: 'Ramen', つけ麺: 'Tsukemen', '油そば・まぜそば': 'Abura Soba', 担々麺: 'Ramen', ちゃんぽん: 'Noodles',
    そば: 'Soba', うどん: 'Udon', ハンバーガー: 'Burger', カレー: 'Japanese Curry', インドカレー: 'Indian Curry',
    インド料理: 'Indian', ネパール料理: 'Nepalese', タイ料理: 'Thai', ベトナム料理: 'Vietnamese', インドネシア料理: 'Indonesian',
    イタリアン: 'Italian', パスタ: 'Pasta', ピザ: 'Pizza', フレンチ: 'French', ビストロ: 'French', スペイン料理: 'Spanish',
    メキシコ料理: 'Mexican', タコス: 'Mexican', トルコ料理: 'Turk', ケバブ: 'Turk', アメリカ料理: 'American', 洋食: 'Western',
    中華料理: 'Chinese', 餃子: 'Gyoza', 寿司: 'Sushi', 回転寿司: 'Sushi', 立ち食い寿司: 'Sushi', とんかつ: 'Katsu', かつ丼: 'Katsu',
    牛カツ: 'Gyukatsu', オムライス: 'Omurice', ステーキ: 'Steak House', ハンバーグ: 'Hamburg', 焼き鳥: 'Yakitori', 居酒屋: 'Izakaya',
    カフェ: 'Cafe', パン: 'Bakery', ファミレス: 'Family', 食堂: 'Teishoku', 定食: 'Teishoku',
};

// Our type for Tabelog's cuisine text, or null when its first word is not in the table.
export function typeOf(cuisine) {
    const first = typeof cuisine === 'string' ? cuisine.split('、')[0].trim() : '';
    return Object.hasOwn(CUISINES, first) ? CUISINES[first] : null;
}

// The three kinds of payment of Tabelog's 支払い方法 row, with the tag of the kind and the tags of
// the methods Tabelog names. The labels are those of App\Models\RestaurantTag::PAYMENT_METHODS.
const PAYMENT_KINDS = [
    { heading: /^カード/, accepted: 'カード可', refused: 'カード不可', tag: 'credit card',
      methods: { VISA: 'VISA', Master: 'Mastercard', JCB: 'JCB', AMEX: 'AMEX', Diners: 'Diners', UnionPay: 'UnionPay' } },
    { heading: /^電子マネー/, accepted: '電子マネー可', refused: '電子マネー不可', tag: 'e-money',
      methods: { '交通系電子マネー（Suicaなど）': 'Suica', iD: 'iD', QUICPay: 'QUICPay', 楽天Edy: 'Edy', nanaco: 'nanaco', WAON: 'WAON' } },
    { heading: /^QR/, accepted: 'QRコード決済可', refused: 'QRコード決済不可', tag: 'QR payment',
      methods: { PayPay: 'PayPay', 'au PAY': 'au PAY', d払い: 'd-barai', 楽天ペイ: 'Rakuten Pay', 'WeChat Pay': 'WeChat Pay', Alipay: 'Alipay' } },
];
export const CASH_ONLY = 'cash only';
// Every payment tag: a place that has one already was looked at, and gets no 'cash only' on top.
export const PAYMENT_TAGS = [...PAYMENT_KINDS.flatMap((kind) => [kind.tag, ...Object.values(kind.methods)]), CASH_ONLY];

const plain = (html) => decodeEntities(html.replace(/<[^>]+>/g, ' ')).replace(/\s+/gu, ' ').trim();

// The payment tags of a Tabelog page: for each kind the page accepts, its tag and the tags of the
// methods it names; 'cash only' alone when the page refuses cards and accepts no other kind (the
// rule of doc/20-payment-methods.md). [] when the page says nothing.
export function paymentTags(html) {
    const row = html.match(/<th>支払い方法<\/th>\s*<td>([\s\S]*?)<\/td>/)?.[1];
    if (!row) return [];
    const tags = [];
    let cardsRefused = false;
    for (const item of row.split('rstinfo-table__pay-item').slice(1)) {
        const lines = [...item.matchAll(/<p([^>]*)>([\s\S]*?)<\/p>/g)].map((m) => ({ notice: /notice/.test(m[1]), text: plain(m[2]) }));
        const heading = lines.find((line) => !line.notice)?.text ?? '';
        const kind = PAYMENT_KINDS.find((k) => k.heading.test(heading));
        if (!kind) continue;
        if (heading === kind.refused && kind.tag === 'credit card') cardsRefused = true;
        if (heading !== kind.accepted) continue;
        tags.push(kind.tag);
        const named = lines.filter((line) => line.notice).flatMap((line) => line.text.replace(/^[（(]|[)）]$/g, '').split('、'));
        for (const word of named) {
            const tag = Object.hasOwn(kind.methods, word.trim()) ? kind.methods[word.trim()] : null;
            if (tag && !tags.includes(tag)) tags.push(tag);
        }
    }
    return tags.length ? tags : cardsRefused ? [CASH_ONLY] : [];
}

// The tags of a place once the payment tags found on Tabelog are added: { list, added, removed },
// or null when nothing changes. The tags the place has stay, with the exceptions that keep the
// seeders true to their rules (doc/20-payment-methods.md): 'cash only' comes alone, so it is not
// added to a place that has a payment tag, and it goes when Tabelog names a way to pay; a method
// comes with its kind, so the kind of a method the place already had is added too.
export function mergePaymentTags(current, found) {
    if (!found.length) return null;
    if (found.includes(CASH_ONLY)) {
        if (current.some((tag) => PAYMENT_TAGS.includes(tag))) return null;
        return { list: [...current, CASH_ONLY], added: [CASH_ONLY], removed: [] };
    }
    const removed = current.filter((tag) => tag === CASH_ONLY);
    const kept = current.filter((tag) => tag !== CASH_ONLY);
    const all = [...kept, ...found];
    const kinds = PAYMENT_KINDS.filter((kind) => Object.values(kind.methods).some((method) => all.includes(method))).map((kind) => kind.tag);
    const added = [...new Set([...found, ...kinds])].filter((tag) => !kept.includes(tag));
    return added.length || removed.length ? { list: [...kept, ...added], added, removed } : null;
}

// The business status of the seeders for a status of tabelogStatus. None for an open page: Tabelog
// only says a closure, and OPERATIONAL in a seeder means that `check` confirmed the place.
const STATUSES = { closed: 'CLOSED_PERMANENTLY', temporarily_closed: 'CLOSED_TEMPORARILY', moved: 'RELOCATED' };

// What a Japanese Tabelog page says, in the words of the seeders: { name_ja, latinName, location, type,
// business_status, official_website, lat, lon, tags, cuisine, address }, each null (tags: []) when
// the page does not say it; throws when the page is not the one of a restaurant (no name on it).
// cuisine and address are Tabelog's own words, for the page to show when
// they gave no type or no location.
export function parseTabelogPage(html) {
    const data = structuredData(html, 'Restaurant');
    const website = html.match(/<p class="homepage">\s*<a[^>]*href="(https?:\/\/[^"\s]+)"/)?.[1];
    const number = (value) => (Number.isFinite(Number(value)) && value !== null && value !== '' ? Number(value) : null);
    const address = data?.address ?? {};
    const info = tabelogPageInfo(html);
    // A list, a search, the front page: no restaurant to read, and no status to take for "open".
    if (!info.name) throw new Error('Tabelog: not the page of a restaurant');
    // Without its branch, like the names of `npm run names`: 博多風龍 of "博多風龍 渋谷店". A name
    // without kana or kanji ("HUB") is only what the sign says, not a Japanese name: the names pass
    // leaves it to a person, and so does this.
    const name = withoutBranch(info.name, info.places);
    return {
        name_ja: hasJapanese(name) ? name : null,
        latinName: hasJapanese(name) ? null : name,
        location: locationOf(address),
        type: typeOf(data?.servesCuisine),
        business_status: Object.hasOwn(STATUSES, tabelogStatus(html)) ? STATUSES[tabelogStatus(html)] : null,
        official_website: website ? decodeEntities(website) : null,
        lat: number(data?.geo?.latitude ?? null),
        lon: number(data?.geo?.longitude ?? null),
        tags: paymentTags(html),
        cuisine: typeof data?.servesCuisine === 'string' ? data.servesCuisine : null,
        address: [address.addressLocality, address.streetAddress].filter((part) => typeof part === 'string').join(' ') || null,
    };
}

// The romanised name of Tabelog's English page, read only when a name is needed and Google gave none.
async function englishName(japaneseLink, fetch) {
    const link = japaneseLink.replace('https://tabelog.com/', 'https://tabelog.com/en/');
    return tabelogPageInfo(await fetchTabelogPage(link, { fetch })).name;
}

// The kinds that have a tabelog_link, the areas of Tabelog to search in turn (A1303 is Shibuya, Ebisu
// and Daikanyama, where nearly every place of the seeders is; null is all of Tokyo), how many
// results of a search are read, and how far from the pin of Google a page is still the place.
const TABELOG_KINDS = ['restaurants', 'bars'];
const SEARCH_AREAS = ['A1303', null];
const SEARCH_RESULTS = 3;
const SAME_PLACE_METRES = 100;

// The time between two requests of a search of Tabelog: a click reads up to two pages of results
// and six restaurants, and the site did not ask for us.
const SEARCH_PAUSE_MS = 500;
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// The Tabelog page of a place that has no Tabelog link: { link, page, name, metres } of the result
// of a search for `keyword` that stands nearest to the place, within 100 m, or { unread } when
// there is none. The first
// results of the area are all read before one is taken: Tabelog sorts them its own way, and the
// shop next door may come before ours. name: the one of the page, branch included, for the note.
// A result that cannot be read is skipped, and its error kept in `unread`: "none found" is not the
// same news when Tabelog refused the pages. A search that fails throws.
async function findTabelogPage({ keyword, lat, lon }, { fetch, pause }) {
    const read = new Set();
    const unread = [];
    let first = true;
    const spaced = async (request) => {
        if (!first) await pause(SEARCH_PAUSE_MS);
        first = false;
        return request();
    };
    for (const area of SEARCH_AREAS) {
        let results;
        try {
            results = await spaced(() => searchTabelog(keyword, { fetch, area }));
        } catch (error) {
            throw new Error(`${error.message} (search)`);
        }
        let nearest = null;
        for (const { link } of results.slice(0, SEARCH_RESULTS)) {
            if (read.has(link)) continue;
            read.add(link);
            try {
                const html = await spaced(() => fetchTabelogPage(link, { fetch }));
                const page = parseTabelogPage(html);
                if (page.lat === null || page.lon === null) continue;
                const metres = distanceMetres(lat, lon, page.lat, page.lon);
                if (metres <= SAME_PLACE_METRES && (!nearest || metres < nearest.metres)) nearest = { link, page, name: tabelogPageInfo(html).name, metres };
            } catch (error) {
                unread.push(error.message); // not a page to read: the next result
            }
        }
        if (nearest) return nearest;
    }
    return { unread };
}

// The suggestions for a place from its two links (either may be empty):
// { fields: { key: { value, source } }, lat, lon, coordinatesSource, tags, notes }.
// Google gives the name and the coordinates, Tabelog everything else, and those two when Google
// does not; the coordinates of Tabelog also come before a Google link that only has those of its view. tags: what mergePaymentTags makes of `tags`, the tags the place has now; only for the
// restaurants (the other kinds have no payment tag). needName: false when the form has a name, so
// the English page of Tabelog is not read for nothing. A link that cannot be read is a note, not an
// error: the other link still fills what it can.
// The Google link also gives the Google place id. Without a Tabelog link, a restaurant or a bar
// that Google pins is searched on Tabelog (findTabelogPage) by the Japanese name of the Google link
// (it has the branch), else by `nameJa` or `name`, the names of the form, else by the name of the
// link; the page found fills `tabelog_link` and is then read like a link of the form. A note names
// it with its distance: the search can find the shop next door. A page found that says closed or
// moved gives its link and nothing else (it may be the shop that was there before). pause: waits between the requests
// of that search (replaced in the tests).
export async function autofill({ kind, googleMapsLink, tabelogLink, tags = [], needName = true, name = '', nameJa = '' }, { fetch = globalThis.fetch, pause = wait } = {}) {
    const result = { fields: {}, lat: null, lon: null, coordinatesSource: null, tags: null, notes: [] };
    const set = (key, value, source) => {
        if (value !== null && value !== undefined && !(key in result.fields)) result.fields[key] = { value, source };
    };
    const place = (lat, lon, source) => {
        if (lat === null || lon === null || result.coordinatesSource) return;
        Object.assign(result, { lat, lon, coordinatesSource: source });
    };

    let view = null; // the coordinates of the view of the Google link, when it has no pin
    let pinned = null; // what the Google link says, when it has the pin of the place
    if (googleMapsLink) {
        try {
            const full = await expandGoogleMapsLink(googleMapsLink, { fetch });
            const google = parseGoogleMapsLink(full);
            if (!google) throw new Error('Google Maps: not a Google Maps link');
            // The link of a Google Maps in Japanese names the place in Japanese: not our English name.
            if (google.address) result.notes.push(`Google Maps: the link names an address, not a place (${google.address})`);
            if (google.name && hasJapanese(google.name)) result.notes.push(`Google Maps: the name in the link is Japanese (${google.name})`);
            else set('name', google.name, 'Google Maps');
            // The numbers of the link of an address are those of the address, not of a place.
            if (!google.address) set('google_place_id', googlePlaceId(full), 'Google Maps link');
            if (google.pin) {
                place(google.lat, google.lon, 'Google Maps');
                pinned = google;
            } else view = google.lat === null ? null : google;
            if (google.lat === null) result.notes.push('Google Maps: no coordinates in the link');
        } catch (error) {
            result.notes.push(error.message);
        }
    }

    let tabelog = tabelogLink ? { link: tabelogJapaneseLink(tabelogLink) } : null;
    if (!tabelogLink && pinned && TABELOG_KINDS.includes(kind)) {
        const keyword = [pinned.name && hasJapanese(pinned.name) ? pinned.name : '', nameJa, name, pinned.name].find((text) => text?.trim())?.trim();
        try {
            const found = keyword ? await findTabelogPage({ keyword, lat: pinned.lat, lon: pinned.lon }, { fetch, pause }) : null;
            if (found?.link) {
                set('tabelog_link', found.link, 'Tabelog search');
                const where = `Tabelog search: found ${found.name}, ${Math.round(found.metres)} m from the pin`;
                const status = found.page.business_status;
                if (status) result.notes.push(`${where}, but its page says ${status}: only the link is filled, check it is the place`);
                else {
                    result.notes.push(`${where}: check it is the place`);
                    tabelog = found;
                }
            } else if (found) {
                const unread = found.unread.length ? ` (${found.unread.length} result${found.unread.length > 1 ? 's' : ''} could not be read: ${found.unread[0]})` : '';
                result.notes.push(`Tabelog: no page found within ${SAME_PLACE_METRES} m of the pin for "${keyword}"${unread}`);
            }
        } catch (error) {
            result.notes.push(error.message);
        }
    }

    if (tabelog) {
        const { link } = tabelog;
        try {
            if (!link) throw new Error('Tabelog: not a Tabelog link');
            const page = tabelog.page ?? parseTabelogPage(await fetchTabelogPage(link, { fetch }));
            for (const key of ['name_ja', 'location', 'type', 'business_status', 'official_website']) set(key, page[key], 'Tabelog');
            if (page.latinName) result.notes.push(`Tabelog: the name has no kana or kanji (${page.latinName}): no Japanese name filled`);
            place(page.lat, page.lon, 'Tabelog');
            if (kind === 'restaurants') result.tags = mergePaymentTags(tags, page.tags);
            if (!page.location && page.address) result.notes.push(`Tabelog: no location known for the address ${page.address}`);
            if (!page.type && page.cuisine) result.notes.push(`Tabelog: no type known for the cuisine ${page.cuisine}`);
            if (needName && !result.fields.name) {
                try {
                    set('name', await englishName(link, fetch), 'Tabelog (English page)');
                    if (result.fields.name) result.notes.push('Tabelog: the name is the romanised one of the English page, its branch included: check it');
                } catch (error) {
                    result.notes.push(`${error.message} (English page)`);
                }
            }
        } catch (error) {
            result.notes.push(error.message);
        }
    }
    if (view) place(view.lat, view.lon, 'Google Maps, the centre of the view');
    return result;
}

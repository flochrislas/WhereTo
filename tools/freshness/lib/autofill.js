// The autofill of the seeder editor (edit.js): what the Google Maps link and the Tabelog link of a
// place say about it, as suggestions for the fields of its form. The page decides what to fill
// (the empty fields only). No Google API call: the name and the coordinates are in the link itself.
// See doc/11-data-freshness.md, section 9.

import { fetchTabelogPage, tabelogJapaneseLink, tabelogPageInfo, tabelogStatus, withoutBranch, structuredData, decodeEntities } from './tabelog.js';

const TIMEOUT_MS = 30_000;

// The hosts of a full Google Maps link, and those of the short links of its Share button.
const GOOGLE_HOST = /^(?:www\.|maps\.)?google\.(?:com|co\.[a-z]{2}|[a-z]{2,3})$/;
const SHORT_HOSTS = ['maps.app.goo.gl', 'goo.gl'];

function parseUrl(link) {
    try {
        return new URL(link);
    } catch {
        return null;
    }
}

// { name, lat, lon } from a full Google Maps link (each null when the link does not say it), or null
// when the link is not one. The coordinates are those of the pin (!3d…!4d…, the last pair: a link
// opened from a search carries the pins of the search first), else those of the view (@lat,lon).
export function parseGoogleMapsLink(link) {
    const url = parseUrl(link);
    if (!url || !GOOGLE_HOST.test(url.hostname) || !url.pathname.startsWith('/maps')) return null;
    let name = null;
    const slug = url.pathname.match(/^\/maps\/place\/([^/@]+)/)?.[1];
    if (slug) {
        try {
            name = decodeURIComponent(slug.replace(/\+/g, ' ')).replace(/\s+/gu, ' ').trim() || null;
        } catch {
            // a cut link: no name
        }
    }
    const pins = [...link.matchAll(/!3d(-?\d+(?:\.\d+)?)!4d(-?\d+(?:\.\d+)?)/g)];
    const view = url.pathname.match(/@(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/);
    const found = pins.at(-1) ?? view;
    const [lat, lon] = found ? [Number(found[1]), Number(found[2])] : [null, null];
    return { name, lat, lon };
}

// The full link a short Google Maps link (maps.app.goo.gl) leads to. Only the short hosts are
// fetched, and the answer must be a Google Maps address: the editor fetches nothing else for a
// link typed in its form.
export async function expandGoogleMapsLink(link, { fetch = globalThis.fetch } = {}) {
    const url = parseUrl(link);
    if (!url || url.protocol !== 'https:' || !SHORT_HOSTS.includes(url.hostname)) return link;
    let response;
    try {
        response = await fetch(link, { signal: AbortSignal.timeout(TIMEOUT_MS) });
    } catch (e) {
        throw new Error(`Google Maps: ${e.cause?.message ?? e.message}`);
    }
    if (!parseGoogleMapsLink(response.url)) throw new Error('Google Maps: the short link does not lead to a place');
    return response.url;
}

// The towns of Shibuya ward as Tabelog writes them, and the `location` the seeders use for them.
// 渋谷 itself is told by its block number: "Shibuya, 1Chome".
const TOWNS = {
    道玄坂: 'Dogenzaka', 宇田川町: 'Udagawa', 桜丘町: 'Sakuragaoka', 神南: 'Jinnan', 猿楽町: 'Sarugaku',
    鶯谷町: 'Uguisudani', 神宮前: 'Jingumae', 代官山町: 'Daikanyama', 円山町: 'Maruyama', 鉢山町: 'Hachiyama',
    東: 'Higashi', 神泉町: 'Shinsen', 南平台町: 'Nanpeidai', 松濤: 'Shoto', 神山町: 'Kamiyama', 恵比寿西: 'Ebisu-nishi',
    恵比寿南: 'Ebisu-minami', 恵比寿: 'Ebisu', 富ヶ谷: 'Tomigaya', 千駄ヶ谷: 'Sendagaya',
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
    return Object.hasOwn(TOWNS, town) ? `Shibuya, ${TOWNS[town]}` : null;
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
            const tag = kind.methods[word.trim()];
            if (tag && !tags.includes(tag)) tags.push(tag);
        }
    }
    return tags.length ? tags : cardsRefused ? [CASH_ONLY] : [];
}

// The tags of a place once the payment tags found on Tabelog are added: { list, added, removed },
// or null when nothing changes. The tags the place has stay, with two exceptions that keep the
// seeders true to their rule ('cash only' comes alone): 'cash only' is not added to a place that
// has a payment tag, and it goes when Tabelog names a way to pay.
export function mergePaymentTags(current, found) {
    if (!found.length) return null;
    if (found.includes(CASH_ONLY)) {
        if (current.some((tag) => PAYMENT_TAGS.includes(tag))) return null;
        return { list: [...current, CASH_ONLY], added: [CASH_ONLY], removed: [] };
    }
    const removed = current.filter((tag) => tag === CASH_ONLY);
    const kept = current.filter((tag) => tag !== CASH_ONLY);
    const added = found.filter((tag) => !kept.includes(tag));
    return added.length || removed.length ? { list: [...kept, ...added], added, removed } : null;
}

// The business status of the seeders for a status of tabelogStatus.
const STATUSES = { open: 'OPERATIONAL', closed: 'CLOSED_PERMANENTLY', temporarily_closed: 'CLOSED_TEMPORARILY', moved: 'RELOCATED' };

// What a Japanese Tabelog page says, in the words of the seeders: { name_ja, location, type,
// business_status, official_website, lat, lon, tags, cuisine, address }, each null (tags: []) when
// the page does not say it. cuisine and address are Tabelog's own words, for the page to show when
// they gave no type or no location.
export function parseTabelogPage(html) {
    const data = structuredData(html, 'Restaurant');
    const website = html.match(/<p class="homepage">\s*<a[^>]*href="(https?:\/\/[^"\s]+)"/)?.[1];
    const number = (value) => (Number.isFinite(Number(value)) && value !== null && value !== '' ? Number(value) : null);
    const address = data?.address ?? {};
    const info = tabelogPageInfo(html);
    return {
        // Without its branch, like the names of `npm run names`: 博多風龍 of "博多風龍 渋谷店".
        name_ja: info.name ? withoutBranch(info.name, info.places) : null,
        location: locationOf(address),
        type: typeOf(data?.servesCuisine),
        business_status: STATUSES[tabelogStatus(html)],
        official_website: website ? decodeEntities(website) : null,
        lat: number(data?.geo?.latitude ?? null),
        lon: number(data?.geo?.longitude ?? null),
        tags: paymentTags(html),
        cuisine: typeof data?.servesCuisine === 'string' ? data.servesCuisine : null,
        address: [address.addressLocality, address.streetAddress].filter((part) => typeof part === 'string').join(' ') || null,
    };
}

// The romanised name of Tabelog's English page, read only when Google gave no name.
async function englishName(japaneseLink, fetch) {
    const link = japaneseLink.replace('https://tabelog.com/', 'https://tabelog.com/en/');
    return tabelogPageInfo(await fetchTabelogPage(link, { fetch })).name;
}

// The suggestions for a place from its two links (either may be empty):
// { fields: { key: { value, source } }, lat, lon, coordinatesSource, tags, notes }.
// Google gives the name and the coordinates, Tabelog everything else, and those two when Google
// does not. tags: what mergePaymentTags makes of `tags`, the tags the place has now; only for the
// restaurants (the other kinds have no payment tag). A link that cannot be read is a note, not an
// error: the other link still fills what it can.
export async function autofill({ kind, googleMapsLink, tabelogLink, tags = [] }, { fetch = globalThis.fetch } = {}) {
    const result = { fields: {}, lat: null, lon: null, coordinatesSource: null, tags: null, notes: [] };
    const set = (key, value, source) => {
        if (value !== null && value !== undefined && !(key in result.fields)) result.fields[key] = { value, source };
    };
    const place = (lat, lon, source) => {
        if (lat === null || lon === null || result.coordinatesSource) return;
        Object.assign(result, { lat, lon, coordinatesSource: source });
    };

    if (googleMapsLink) {
        try {
            const google = parseGoogleMapsLink(await expandGoogleMapsLink(googleMapsLink, { fetch }));
            if (!google) throw new Error('Google Maps: not a Google Maps link');
            set('name', google.name, 'Google Maps');
            place(google.lat, google.lon, 'Google Maps');
            if (google.lat === null) result.notes.push('Google Maps: no coordinates in the link');
        } catch (error) {
            result.notes.push(error.message);
        }
    }

    if (tabelogLink) {
        const link = tabelogJapaneseLink(tabelogLink);
        try {
            if (!link) throw new Error('Tabelog: not a Tabelog link');
            const page = parseTabelogPage(await fetchTabelogPage(link, { fetch }));
            for (const key of ['name_ja', 'location', 'type', 'business_status', 'official_website']) set(key, page[key], 'Tabelog');
            place(page.lat, page.lon, 'Tabelog');
            if (kind === 'restaurants') result.tags = mergePaymentTags(tags, page.tags);
            if (!page.location && page.address) result.notes.push(`Tabelog: no location known for the address ${page.address}`);
            if (!page.type && page.cuisine) result.notes.push(`Tabelog: no type known for the cuisine ${page.cuisine}`);
            if (!result.fields.name) {
                try {
                    set('name', await englishName(link, fetch), 'Tabelog (English page)');
                } catch (error) {
                    result.notes.push(`${error.message} (English page)`);
                }
            }
        } catch (error) {
            result.notes.push(error.message);
        }
    }
    return result;
}

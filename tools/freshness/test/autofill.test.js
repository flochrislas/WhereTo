// The autofill of the seeder editor: the Google Maps link, the Tabelog page, and both together
// with a fake fetch (no network).

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DEFAULT_SEEDERS_DIR } from '../lib/seeders.js';
import { parseGoogleMapsLink, expandGoogleMapsLink, locationOf, typeOf, paymentTags, mergePaymentTags, parseTabelogPage, autofill, PAYMENT_TAGS } from '../lib/autofill.js';

const fixture = (name) => readFileSync(new URL(`./fixtures/${name}`, import.meta.url), 'utf8');
const OPEN = fixture('tabelog-autofill.html');
const CLOSED = fixture('tabelog-closed.html');
const GOOGLE = 'https://www.google.co.jp/maps/place/Hakata+Furyu/@35.6585187,139.6983918,21z/data=!4m5!3m4!1s0x60188b5629325fa5:0x59eb6bd6fac9b856!8m2!3d35.6585287!4d139.6984743';
const TABELOG = 'https://tabelog.com/tokyo/A1303/A130301/13160788/';

// A fetch that answers from a table of address => HTML (or a function), and notes what was asked.
function fakeFetch(pages) {
    const asked = [];
    const fetch = async (url) => {
        asked.push(url);
        const page = pages[url];
        if (page === undefined) return { ok: false, status: 404, url, text: async () => '' };
        if (typeof page === 'function') return page(url);
        if (page.redirect) return { ok: false, status: 301, headers: new Headers({ location: page.redirect }), body: null };
        return { ok: true, status: 200, url, text: async () => page };
    };
    return { fetch, asked };
}

test('a Google Maps link gives the name and the coordinates of the pin', () => {
    assert.deepEqual(parseGoogleMapsLink(GOOGLE), { name: 'Hakata Furyu', lat: 35.6585287, lon: 139.6984743, pin: true, address: null });
    // A Japanese name is percent-encoded in the link.
    assert.equal(parseGoogleMapsLink('https://www.google.com/maps/place/%E5%85%89%E9%86%A4/@35.6585586,139.698453,21z').name, '光醤');
    // A link opened from a search carries the pins of the search first: the last pair is the place.
    const fromSearch = 'https://www.google.com/maps/place/A/@35.1,139.1,17z/data=!3m5!3d35.5!4d139.5!4m3!8m2!3d35.6!4d139.7';
    assert.deepEqual(parseGoogleMapsLink('https://www.google.com/maps/search/ramen/@35.1,139.1,15z/data=!3d35.5!4d139.5'), { name: null, lat: null, lon: null, pin: false, address: null });
    assert.deepEqual(parseGoogleMapsLink(fromSearch), { name: 'A', lat: 35.6, lon: 139.7, pin: true, address: null });
    // No pin: the coordinates of the view.
    assert.deepEqual(parseGoogleMapsLink('https://www.google.com/maps/place/A/@35.1,139.1,17z'), { name: 'A', lat: 35.1, lon: 139.1, pin: false, address: null });
    assert.deepEqual(parseGoogleMapsLink('https://www.google.com/maps/search/ramen'), { name: null, lat: null, lon: null, pin: false, address: null });
    // The view of a search, of a route or of the bare map is where the screen was, not a place.
    for (const link of ['https://www.google.com/maps/search/ramen/@35.65,139.70,15z', 'https://www.google.com/maps/@35.6,139.7,15z', 'https://www.google.com/maps/dir/Shibuya/Ebisu/@35.6,139.7,14z']) {
        assert.deepEqual(parseGoogleMapsLink(link), { name: null, lat: null, lon: null, pin: false, address: null }, link);
    }
    assert.equal(parseGoogleMapsLink('https://www.google.com.tw/maps/place/A/@35.1,139.1,17z').name, 'A');
    // A dropped pin or an address under /maps/place/: no name.
    const pin = parseGoogleMapsLink("https://www.google.com/maps/place/35%C2%B039'31.0%22N+139%C2%B041'54.0%22E/@35.6586,139.6983,17z/data=!3d35.6586!4d139.6983");
    assert.deepEqual([pin.name, pin.address, pin.lat], [null, `35°39'31.0"N 139°41'54.0"E`, 35.6586]);
    assert.equal(parseGoogleMapsLink('https://www.google.com/maps/place/2+Chome-8-8+Dogenzaka,+Shibuya,+Tokyo/@35.1,139.1,17z').address, '2 Chome-8-8 Dogenzaka, Shibuya, Tokyo');
    assert.equal(parseGoogleMapsLink('https://www.google.com/maps/place/35.6586,139.6983/@35.6586,139.6983,17z').name, null);
    assert.equal(parseGoogleMapsLink('https://www.google.com/maps/place/Bar+8/@35.1,139.1,17z').name, 'Bar 8');
});

test('a link that is not a Google Maps address gives nothing', () => {
    for (const link of ['', 'not a link', 'https://example.com/maps/place/A/@35.1,139.1', 'https://www.google.com/search?q=maps', 'https://google.com.evil.example/maps/place/A']) {
        assert.equal(parseGoogleMapsLink(link), null, link);
    }
});

// A fetch for the short links: a table of address => the address it redirects to (none: a 200).
function redirecting(hops) {
    const asked = [];
    const fetch = async (url, options) => {
        asked.push(url);
        assert.equal(options.redirect, 'manual');
        const to = hops[url];
        return { status: to ? 302 : 200, headers: new Headers(to ? { location: to } : {}), body: null };
    };
    return { fetch, asked };
}

test('a short Google link is followed to the full one, and nothing else is fetched', async () => {
    const short = 'https://maps.app.goo.gl/abc123';
    const { fetch, asked } = redirecting({ [short]: GOOGLE, 'https://goo.gl/maps/old': short });
    assert.equal(await expandGoogleMapsLink(short, { fetch }), GOOGLE);
    assert.equal(await expandGoogleMapsLink('https://goo.gl/maps/old', { fetch }), GOOGLE);
    assert.deepEqual(asked, [short, 'https://goo.gl/maps/old', short]);
    // The link shared by the phone app goes through maps.google.com?q=… before the place.
    const app = redirecting({ [short]: 'https://maps.google.com/?q=Hakata+Furyu&ftid=0x1:0x2', 'https://maps.google.com/?q=Hakata+Furyu&ftid=0x1:0x2': GOOGLE });
    assert.equal(await expandGoogleMapsLink(short, { fetch: app.fetch }), GOOGLE);
    // Not short links: given back as they are, unfetched (goo.gl shortened any address, only /maps/ is ours).
    for (const link of [GOOGLE, 'http://169.254.169.254/latest', 'https://goo.gl/abc', 'http://maps.app.goo.gl/abc123']) {
        assert.equal(await expandGoogleMapsLink(link, { fetch }), link);
    }
    assert.equal(asked.length, 3);
});

test('a short link that leads elsewhere is refused before that address is fetched', async () => {
    const short = 'https://maps.app.goo.gl/abc123';
    for (const to of ['http://192.168.1.1/admin', 'https://example.com/maps/place/A', undefined]) {
        const { fetch, asked } = redirecting({ [short]: to });
        await assert.rejects(expandGoogleMapsLink(short, { fetch }), /does not lead to a place/);
        assert.deepEqual(asked, [short]);
    }
    // A redirection that is not an address is refused the same way.
    const bad = redirecting({ [short]: 'https://[bad' });
    await assert.rejects(expandGoogleMapsLink(short, { fetch: bad.fetch }), /Google Maps: the short link does not lead to a place/);
    // A loop of short links ends.
    const loop = redirecting({ [short]: short });
    await assert.rejects(expandGoogleMapsLink(short, { fetch: loop.fetch }), /does not lead to a place/);
    assert.equal(loop.asked.length, 5);
});

test('the location follows the seeders: the town of Shibuya ward, the block number for 渋谷 itself', () => {
    const at = (streetAddress, addressLocality = '渋谷区') => locationOf({ streetAddress, addressLocality });
    assert.equal(at('道玄坂2-8-8'), 'Shibuya, Dogenzaka');
    assert.equal(at('宇田川町31-1'), 'Shibuya, Udagawa');
    assert.equal(at('渋谷3-21-3'), 'Shibuya, 3Chome');
    assert.equal(at('渋谷１－２－３'), 'Shibuya, 1Chome');
    assert.equal(at('神宮前6-1-1'), 'Harajuku');
    assert.equal(at('恵比寿西1-1-1'), 'Ebisu');
    assert.equal(at('どこか1-2-3'), null);
    assert.equal(at('道玄坂2-8-8', '新宿区'), null);
    assert.equal(locationOf(undefined), null);
});

test('the type is the one of the first cuisine, when the table knows it', () => {
    assert.equal(typeOf('ラーメン、つけ麺'), 'Ramen');
    assert.equal(typeOf('ハンバーガー'), 'Burger');
    assert.equal(typeOf('ダイニングバー、居酒屋'), null);
    assert.equal(typeOf(undefined), null);
});

test('the payment tags are the kinds the page accepts and the methods it names', () => {
    assert.deepEqual(paymentTags(OPEN), ['credit card', 'VISA', 'Mastercard', 'JCB', 'e-money', 'Suica', 'iD']);
    assert.deepEqual(paymentTags(CLOSED), []);
});

test('a page that refuses cards and accepts nothing else is cash only', () => {
    const row = (...items) => `<th>支払い方法</th><td>${items.map((i) => `<div class="rstinfo-table__pay-item"><p>${i}</p></div>`).join('')}</td>`;
    assert.deepEqual(paymentTags(row('カード不可', '電子マネー不可', 'QRコード決済不可')), ['cash only']);
    assert.deepEqual(paymentTags(row('カード不可', '電子マネー不可')), ['cash only']);
    assert.deepEqual(paymentTags(row('カード不可', 'QRコード決済可')), ['QR payment']);
    // A word that is no method, even one every object answers to, is no tag.
    assert.deepEqual(paymentTags('<th>支払い方法</th><td><div class="rstinfo-table__pay-item"><p>カード可</p><p class="rstinfo-table__notice">（constructor、VISA、Unknown）</p></div></td>'), ['credit card', 'VISA']);
    // Cards not mentioned: nothing is known.
    assert.deepEqual(paymentTags(row('電子マネー不可')), []);
});

test('the payment tags found are added to the tags of the place', () => {
    const found = ['credit card', 'VISA', 'e-money'];
    assert.deepEqual(mergePaymentTags(['ramen', 'VISA'], found), { list: ['ramen', 'VISA', 'credit card', 'e-money'], added: ['credit card', 'e-money'], removed: [] });
    assert.equal(mergePaymentTags(['ramen', 'credit card', 'VISA', 'e-money', 'JCB'], found), null);
    assert.equal(mergePaymentTags(['ramen'], []), null);
    // A method the place already had gets its kind too: the seeders never have one without the other.
    assert.deepEqual(mergePaymentTags(['VISA'], ['QR payment', 'PayPay']), { list: ['VISA', 'QR payment', 'PayPay', 'credit card'], added: ['QR payment', 'PayPay', 'credit card'], removed: [] });
});

test("'cash only' comes alone: not added next to a payment tag, dropped when Tabelog names a way to pay", () => {
    assert.deepEqual(mergePaymentTags(['ramen'], ['cash only']), { list: ['ramen', 'cash only'], added: ['cash only'], removed: [] });
    assert.equal(mergePaymentTags(['ramen', 'VISA'], ['cash only']), null);
    assert.equal(mergePaymentTags(['ramen', 'cash only'], ['cash only']), null);
    assert.deepEqual(mergePaymentTags(['ramen', 'cash only'], ['QR payment', 'PayPay']), { list: ['ramen', 'QR payment', 'PayPay'], added: ['QR payment', 'PayPay'], removed: ['cash only'] });
});

test('a Tabelog page is read in the words of the seeders', () => {
    assert.deepEqual(parseTabelogPage(OPEN), {
        name_ja: '博多風龍',
        latinName: null,
        location: 'Shibuya, Dogenzaka',
        type: 'Ramen',
        business_status: null, // an open page confirms nothing
        official_website: 'https://example.com/furyu?a=1&b=2',
        lat: 35.6585374187088,
        lon: 139.69847375420284,
        tags: ['credit card', 'VISA', 'Mastercard', 'JCB', 'e-money', 'Suica', 'iD'],
        cuisine: 'ラーメン、つけ麺',
        address: '渋谷区 道玄坂2-8-8',
    });
    assert.throws(() => parseTabelogPage('<html><title>食べログ</title></html>'), /not the page of a restaurant/);
    const closed = parseTabelogPage(CLOSED);
    assert.equal(closed.business_status, 'CLOSED_PERMANENTLY');
    assert.equal(closed.name_ja, '七志 とんこつ編');
    assert.deepEqual([closed.location, closed.type, closed.official_website, closed.lat, closed.lon], [null, null, null, null, null]);
});

test('both links: Google gives the name and the coordinates, Tabelog the rest', async () => {
    const { fetch, asked } = fakeFetch({ [TABELOG]: OPEN });
    const result = await autofill({ kind: 'restaurants', googleMapsLink: GOOGLE, tabelogLink: TABELOG }, { fetch });
    assert.deepEqual(result.fields.name, { value: 'Hakata Furyu', source: 'Google Maps' });
    assert.deepEqual(result.fields.name_ja, { value: '博多風龍', source: 'Tabelog' });
    assert.deepEqual(Object.keys(result.fields), ['name', 'name_ja', 'location', 'type', 'official_website']);
    assert.deepEqual([result.lat, result.lon, result.coordinatesSource], [35.6585287, 139.6984743, 'Google Maps']);
    assert.equal(result.tags.added.length, 7);
    assert.deepEqual(result.notes, []);
    const tagged = await autofill({ kind: 'restaurants', googleMapsLink: GOOGLE, tabelogLink: TABELOG, tags: ['ramen', 'VISA'] }, { fetch });
    assert.deepEqual(tagged.tags.list, ['ramen', 'VISA', 'credit card', 'Mastercard', 'JCB', 'e-money', 'Suica', 'iD']);
    asked.pop();
    assert.deepEqual(asked, [TABELOG]); // the English page is not read when Google names the place
});

test('Tabelog alone: its coordinates, and the name of its English page', async () => {
    const english = '<script type="application/ld+json">{"@type":"Restaurant","name":"Hakata Fuu Ryuu Shibuya ten"}</script>';
    const { fetch, asked } = fakeFetch({ [TABELOG]: OPEN, 'https://tabelog.com/en/tokyo/A1303/A130301/13160788/': english });
    // The link of a translated page is read on its Japanese page.
    const result = await autofill({ kind: 'bars', googleMapsLink: '', tabelogLink: 'https://tabelog.com/en/tokyo/A1303/A130301/13160788/' }, { fetch });
    assert.deepEqual(result.fields.name, { value: 'Hakata Fuu Ryuu Shibuya ten', source: 'Tabelog (English page)' });
    assert.deepEqual([result.lat, result.lon, result.coordinatesSource], [35.6585374187088, 139.69847375420284, 'Tabelog']);
    assert.match(result.notes.join(), /romanised/);
    // A form that has a name: the English page is not read.
    const named = fakeFetch({ [TABELOG]: OPEN });
    const kept = await autofill({ kind: 'bars', googleMapsLink: '', tabelogLink: TABELOG, needName: false }, { fetch: named.fetch });
    assert.equal(kept.fields.name, undefined);
    assert.deepEqual(named.asked, [TABELOG]);
    assert.deepEqual(kept.notes, []);
    assert.equal(result.tags, null); // payment tags are for the restaurants
    assert.equal(asked[0], TABELOG);
});

test('a link that cannot be read is a note, and the other link still answers', async () => {
    const { fetch } = fakeFetch({});
    const result = await autofill({ kind: 'restaurants', googleMapsLink: GOOGLE, tabelogLink: TABELOG }, { fetch });
    assert.equal(result.fields.name.value, 'Hakata Furyu');
    assert.deepEqual(result.notes, ['Tabelog: HTTP 404']);
    const wrong = await autofill({ kind: 'restaurants', googleMapsLink: 'https://example.com/', tabelogLink: 'https://example.com/' }, { fetch });
    assert.deepEqual(wrong.fields, {});
    assert.deepEqual(wrong.notes, ['Google Maps: not a Google Maps link', 'Tabelog: not a Tabelog link']);
});

test('a Tabelog page that is not a restaurant, and a Japanese name in the Google link, fill nothing', async () => {
    const japanese = 'https://www.google.com/maps/place/%E5%85%89%E9%86%A4/@35.6585586,139.698453,21z';
    const { fetch } = fakeFetch({ [TABELOG]: '<html><title>食べログ</title></html>' });
    const result = await autofill({ kind: 'restaurants', googleMapsLink: japanese, tabelogLink: TABELOG }, { fetch });
    assert.deepEqual(result.fields, {});
    assert.deepEqual([result.lat, result.lon, result.coordinatesSource], [35.6585586, 139.698453, 'Google Maps, the centre of the view']);
    assert.deepEqual(result.notes, ['Google Maps: the name in the link is Japanese (光醤)', 'Tabelog: not the page of a restaurant']);
});

test('a closed Tabelog page gives its status; a redirection away from Tabelog is not followed', async () => {
    const moved = 'https://tabelog.com/tokyo/A1303/A130301/1/';
    const { fetch, asked } = fakeFetch({ [TABELOG]: CLOSED, [moved]: { redirect: TABELOG }, 'https://tabelog.com/away/': { redirect: 'http://127.0.0.1:8010/' } });
    const closed = await autofill({ kind: 'restaurants', googleMapsLink: '', tabelogLink: moved, needName: false }, { fetch });
    assert.deepEqual(closed.fields.business_status, { value: 'CLOSED_PERMANENTLY', source: 'Tabelog' });
    const away = await autofill({ kind: 'restaurants', googleMapsLink: '', tabelogLink: 'https://tabelog.com/away/', needName: false }, { fetch });
    assert.deepEqual(away.notes, ['Tabelog: the link redirects away from Tabelog']);
    assert.deepEqual(asked, [moved, TABELOG, 'https://tabelog.com/away/']);
});

test('the view of a Google link comes after the coordinates of Tabelog; a Latin name is not a Japanese name', async () => {
    const view = 'https://www.google.com/maps/place/HUB/@35.1,139.1,17z';
    const page = '<script type="application/ld+json">{"@type":"Restaurant","name":"HUB 渋谷店","address":{"addressLocality":"渋谷区","streetAddress":"宇田川町3-10"},"geo":{"latitude":35.66,"longitude":139.69}}</script>';
    const { fetch } = fakeFetch({ [TABELOG]: page });
    const result = await autofill({ kind: 'bars', googleMapsLink: view, tabelogLink: TABELOG }, { fetch });
    assert.deepEqual([result.lat, result.lon, result.coordinatesSource], [35.66, 139.69, 'Tabelog']);
    assert.equal(result.fields.name_ja, undefined);
    assert.deepEqual(result.notes, ['Tabelog: the name has no kana or kanji (HUB): no Japanese name filled']);
});

test('a Google link of an address gives no name: a note, and the name of Tabelog', async () => {
    const address = 'https://www.google.com/maps/place/2+Chome-8-8+Dogenzaka,+Shibuya,+Tokyo/@35.1,139.1,17z';
    const { fetch } = fakeFetch({ [TABELOG]: OPEN, 'https://tabelog.com/en/tokyo/A1303/A130301/13160788/': '<script type="application/ld+json">{"@type":"Restaurant","name":"Hakata Fuu Ryuu"}</script>' });
    const result = await autofill({ kind: 'restaurants', googleMapsLink: address, tabelogLink: TABELOG }, { fetch });
    assert.equal(result.fields.name.source, 'Tabelog (English page)');
    assert.equal(result.notes[0], 'Google Maps: the link names an address, not a place (2 Chome-8-8 Dogenzaka, Shibuya, Tokyo)');
});

test('what Tabelog says and the tables do not know is told in a note', async () => {
    const page = '<script type="application/ld+json">{"@type":"Restaurant","name":"店","address":{"addressLocality":"新宿区","streetAddress":"新宿1-1"},"servesCuisine":"ダイニングバー"}</script>';
    const { fetch } = fakeFetch({ [TABELOG]: page });
    const result = await autofill({ kind: 'restaurants', googleMapsLink: GOOGLE, tabelogLink: TABELOG }, { fetch });
    assert.deepEqual(result.notes, ['Tabelog: no location known for the address 新宿区 新宿1-1', 'Tabelog: no type known for the cuisine ダイニングバー']);
});

test('every payment tag the autofill can give is a tag of the restaurants', () => {
    const seeder = readFileSync(join(DEFAULT_SEEDERS_DIR, 'RestaurantTagsTableSeeder.php'), 'utf8');
    for (const tag of PAYMENT_TAGS) assert.ok(seeder.includes(`'label' => '${tag}'`), tag);
});

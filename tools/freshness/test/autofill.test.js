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
        return { ok: true, status: 200, url, text: async () => page };
    };
    return { fetch, asked };
}

test('a Google Maps link gives the name and the coordinates of the pin', () => {
    assert.deepEqual(parseGoogleMapsLink(GOOGLE), { name: 'Hakata Furyu', lat: 35.6585287, lon: 139.6984743 });
    // A Japanese name is percent-encoded in the link.
    assert.equal(parseGoogleMapsLink('https://www.google.com/maps/place/%E5%85%89%E9%86%A4/@35.6585586,139.698453,21z').name, '光醤');
    // A link opened from a search carries the pins of the search first: the last pair is the place.
    const fromSearch = 'https://www.google.com/maps/place/A/@35.1,139.1,17z/data=!3m5!3d35.5!4d139.5!4m3!8m2!3d35.6!4d139.7';
    assert.deepEqual(parseGoogleMapsLink(fromSearch), { name: 'A', lat: 35.6, lon: 139.7 });
    // No pin: the coordinates of the view.
    assert.deepEqual(parseGoogleMapsLink('https://www.google.com/maps/place/A/@35.1,139.1,17z'), { name: 'A', lat: 35.1, lon: 139.1 });
    assert.deepEqual(parseGoogleMapsLink('https://www.google.com/maps/search/ramen'), { name: null, lat: null, lon: null });
});

test('a link that is not a Google Maps address gives nothing', () => {
    for (const link of ['', 'not a link', 'https://example.com/maps/place/A/@35.1,139.1', 'https://www.google.com/search?q=maps', 'https://google.com.evil.example/maps/place/A']) {
        assert.equal(parseGoogleMapsLink(link), null, link);
    }
});

test('only a short Google link is fetched, and it must lead to Google Maps', async () => {
    const short = 'https://maps.app.goo.gl/abc123';
    const { fetch, asked } = fakeFetch({ [short]: () => ({ ok: true, status: 200, url: GOOGLE }) });
    assert.equal(await expandGoogleMapsLink(short, { fetch }), GOOGLE);
    assert.equal(await expandGoogleMapsLink(GOOGLE, { fetch }), GOOGLE);
    assert.equal(await expandGoogleMapsLink('http://169.254.169.254/latest', { fetch }), 'http://169.254.169.254/latest');
    assert.deepEqual(asked, [short]);
    const elsewhere = fakeFetch({ [short]: () => ({ ok: true, status: 200, url: 'https://example.com/' }) });
    await assert.rejects(expandGoogleMapsLink(short, { fetch: elsewhere.fetch }), /does not lead to a place/);
});

test('the location follows the seeders: the town of Shibuya ward, the block number for 渋谷 itself', () => {
    const at = (streetAddress, addressLocality = '渋谷区') => locationOf({ streetAddress, addressLocality });
    assert.equal(at('道玄坂2-8-8'), 'Shibuya, Dogenzaka');
    assert.equal(at('宇田川町31-1'), 'Shibuya, Udagawa');
    assert.equal(at('渋谷3-21-3'), 'Shibuya, 3Chome');
    assert.equal(at('渋谷１－２－３'), 'Shibuya, 1Chome');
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
    // Cards not mentioned: nothing is known.
    assert.deepEqual(paymentTags(row('電子マネー不可')), []);
});

test('the payment tags found are added to the tags of the place', () => {
    const found = ['credit card', 'VISA', 'e-money'];
    assert.deepEqual(mergePaymentTags(['ramen', 'VISA'], found), { list: ['ramen', 'VISA', 'credit card', 'e-money'], added: ['credit card', 'e-money'], removed: [] });
    assert.equal(mergePaymentTags(['ramen', 'credit card', 'VISA', 'e-money', 'JCB'], found), null);
    assert.equal(mergePaymentTags(['ramen'], []), null);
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
        location: 'Shibuya, Dogenzaka',
        type: 'Ramen',
        business_status: 'OPERATIONAL',
        official_website: 'https://example.com/furyu?a=1&b=2',
        lat: 35.6585374187088,
        lon: 139.69847375420284,
        tags: ['credit card', 'VISA', 'Mastercard', 'JCB', 'e-money', 'Suica', 'iD'],
        cuisine: 'ラーメン、つけ麺',
        address: '渋谷区 道玄坂2-8-8',
    });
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
    assert.deepEqual(Object.keys(result.fields), ['name', 'name_ja', 'location', 'type', 'business_status', 'official_website']);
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

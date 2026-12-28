import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseSeederFull } from '../lib/seeders.js';
import { keyType, knownKeys, validateEdit, reportKind, mapReport, OPTIONAL_KEYS, reportLabel, SCORE_SCALES, TAG_GROUPS } from '../lib/editor.js';
import { readTags, DEFAULT_SEEDERS_DIR } from '../lib/seeders.js';

const FIXTURES = new URL('./fixtures/', import.meta.url).pathname;
const places = parseSeederFull(readFileSync(join(FIXTURES, 'RestaurantsTableSeeder.php'), 'utf8'), 'restaurants');

test('the type comes from the key, not from the current value', () => {
    assert.deepEqual(keyType('official_website', null), { type: 'url', nullable: true });
    assert.deepEqual(keyType('visit_date', '2017-09-05 13:00:00'), { type: 'datetime', nullable: true });
    assert.deepEqual(keyType('lunch_price', 900), { type: 'number', nullable: true });
    assert.deepEqual(keyType('score_food', 2), { type: 'number', nullable: false });
    assert.deepEqual(keyType('visited', true), { type: 'boolean', nullable: false });
    assert.deepEqual(keyType('experience', 'x'), { type: 'longtext', nullable: false });
    assert.deepEqual(keyType('business_status', undefined), { type: 'status', nullable: true });
    assert.deepEqual(keyType('google_place_id', undefined), { type: 'id', nullable: true });
    assert.deepEqual(keyType('name_ja', undefined), { type: 'text', nullable: true });
    // An unknown key: from its value.
    assert.deepEqual(keyType('mystery', 3), { type: 'number', nullable: true });
    assert.deepEqual(keyType('mystery', null), { type: 'text', nullable: true });
});

test('knownKeys lists the keys of the kind, name first, the optional ones next, always', () => {
    const keys = knownKeys('restaurants', places);
    assert.deepEqual(keys.slice(0, 4), ['name', ...OPTIONAL_KEYS]);
    assert.ok(keys.includes('tabelog_link') && keys.includes('score_food'));
    assert.equal(new Set(keys).size, keys.length);
    assert.deepEqual(knownKeys('bars', []), ['name', ...OPTIONAL_KEYS]);
});

test('validateEdit checks the type of each key, then the low-level rules', () => {
    assert.doesNotThrow(() => validateEdit({ fields: { lunch_price: 0 } }));
    assert.doesNotThrow(() => validateEdit({ fields: { lunch_price: null } }));
    assert.doesNotThrow(() => validateEdit({ fields: { official_website: null } }));
    assert.doesNotThrow(() => validateEdit({ fields: { visit_date: '2017-09-05 13:00:00' } }));
    assert.throws(() => validateEdit({ fields: { lunch_price: '900' } }), /lunch_price.*number/);
    assert.throws(() => validateEdit({ fields: { score_food: null } }), /score_food.*cannot be null/);
    assert.throws(() => validateEdit({ fields: { visited: 'yes' } }), /visited.*true or false/);
    assert.throws(() => validateEdit({ fields: { visit_date: '2017-09-05T13:00' } }), /visit_date.*YYYY-MM-DD HH:MM:SS/);
    assert.throws(() => validateEdit({ fields: { official_website: 'not a url' } }), /official_website.*http/);
    assert.throws(() => validateEdit({ fields: { location: null } }), /location.*cannot be null/);
    assert.throws(() => validateEdit({ fields: { name: '' } }), /name/); // from checkPlaceEdit
    // The whole-number columns: a score is a smallint, the price an integer.
    assert.doesNotThrow(() => validateEdit({ fields: { score_food: 5, score: 0, lunch_price: 40000 } }));
    assert.throws(() => validateEdit({ fields: { score_food: 40000 } }), /score_food.*whole number from -32768 to 32767/);
    assert.throws(() => validateEdit({ fields: { score: 2.5 } }), /score.*whole number/);
    assert.throws(() => validateEdit({ fields: { lunch_price: 900.5 } }), /lunch_price.*whole number/);
    assert.throws(() => validateEdit({ fields: { lunch_price: 3e9 } }), /lunch_price.*whole number/);
});

test('reportKind tells a names report from a check report', () => {
    assert.equal(reportKind({ source: 'OpenStreetMap', results: [] }), 'names');
    assert.equal(reportKind({ results: [] }), 'check');
});

test('mapReport attaches each result to a place id, by kind, name and coordinates, always', () => {
    const result = (name, lat, lon, extra = {}) => ({ kind: 'restaurants', name, lat, lon, verdict: 'operational', ...extra });
    const report = { results: [
        result('Hakata Furyu', 35.658545, 139.698468, { verdict: 'closed_permanently' }),
        result("Mc Donald's", 35.661000, 139.698000), // the second of two with that name
        result('Usagi', 35.662000, 139.700500), // two blocks, same name, same coordinates
        result('Go Go Curry', 35.0, 139.0), // a unique name, but the place moved since the report: no match
        result('Nowhere', 35, 139),
        { kind: 'karaokes', name: 'Hakata Furyu', lat: 35.658545, lon: 139.698468 }, // another kind
    ] };
    const { kind, byId, unmatched } = mapReport(report, places);
    assert.equal(kind, 'check');
    assert.equal(byId['restaurants/0'].verdict, 'closed_permanently');
    assert.equal(byId['restaurants/2'], undefined);
    assert.equal(byId['restaurants/3'], undefined);
    assert.equal(byId['restaurants/4'].name, "Mc Donald's");
    assert.equal(byId['restaurants/11'].name, 'Usagi');
    assert.equal(byId['restaurants/12'].name, 'Usagi');
    assert.deepEqual(unmatched.map((r) => `${r.kind}/${r.name}`), ['restaurants/Go Go Curry', 'restaurants/Nowhere', 'karaokes/Hakata Furyu']);
});

test('reportLabel tells the reports apart: time, kinds, type, Tabelog, partial', () => {
    assert.equal(reportLabel('2026-11-19T2001-all.json', { date: '2026-11-19' }), '2026-11-19 20:01  all  check');
    assert.equal(reportLabel('2026-11-19T1916-restaurants.json', { date: '2026-11-19' }), '2026-11-19 19:16  restaurants  check');
    assert.equal(reportLabel('2026-11-19T2000-names.json', { date: '2026-11-19', source: 'OpenStreetMap' }), '2026-11-19 20:00  names');
    assert.equal(reportLabel('2026-11-25T1700-names.json', { date: '2026-11-25', source: 'Tabelog (tabelog.com)' }), '2026-11-25 17:00  names from Tabelog');
    assert.equal(reportLabel('2026-11-20T1918-all+tabelog.json', { date: '2026-11-19', tabelog: { from: '2026-11-19T2001-all.json' } }), '2026-11-20 19:18  all  check + Tabelog (on the 2026-11-19 20:01 check)');
    assert.equal(reportLabel('2026-11-18T0930-bars.json', { date: '2026-11-18', partial: true }), '2026-11-18 09:30  bars  check, partial');
    assert.equal(reportLabel('odd.json', { date: '2026-11-18' }), 'odd.json  check'); // a name the tool did not write
});

test('the scales of the scores are those the site shows to its visitors', () => {
    // The words of lang/en/scores.php, read in the file ('lunch' => [ 'title' => ..., 'levels' => ['horrible', ...] ]);
    // the column of a score is its name after "score_" (App\\Support\\Scores)
    const php = readFileSync(new URL('../../../source/lang/en/scores.php', import.meta.url), 'utf8');
    const site = {};
    for (const [, key, levels] of php.matchAll(/'(\w+)' => \[\s*'title' => [^\n]*\n\s*'levels' => \[([^\]]*)\]/g)) {
        site[`score_${key}`] = [...levels.matchAll(/'([^']*)'/g)].map((m) => m[1]);
    }
    assert.deepEqual(Object.keys(site), ['score_lunch', 'score_food', 'score_place', 'score_price', 'score_date']);
    assert.deepEqual(SCORE_SCALES.restaurants, site);
    assert.deepEqual(SCORE_SCALES.restaurants.score_lunch, ['horrible', 'meh...', 'good', 'great', 'excellent']);
    // The other kinds have scores without a written scale: no reminder for them
    assert.deepEqual(Object.keys(SCORE_SCALES), ['restaurants']);
});

test('the tags of a kind are read from its tag seeder, in groups: the highest type first, then the constants', () => {
    assert.deepEqual(readTags(FIXTURES, 'restaurants'), [
        { label: 'ramen', group: '100' }, { label: 'pizza', group: '100' }, { label: 'pasta', group: '100' },
        { label: 'japanese', group: '80' },
        { label: "chef's table", group: '60' },
        { label: 'credit card', group: 'PAYMENT_KIND' },
        { label: 'VISA', group: 'PAYMENT' },
    ]);
    // A kind without a tag seeder (the fixtures of the other kinds): no tag to offer
    assert.deepEqual(readTags(FIXTURES, 'karaokes'), []);
});

test('the real tag seeders are read whole, and the groups of the restaurants have a name', () => {
    const restaurants = readTags(DEFAULT_SEEDERS_DIR, 'restaurants');
    const php = readFileSync(join(DEFAULT_SEEDERS_DIR, 'RestaurantTagsTableSeeder.php'), 'utf8');
    assert.equal(restaurants.length, php.match(/::create\(/g).length);
    assert.ok(restaurants.length > 90);
    assert.deepEqual(restaurants.find((tag) => tag.label === 'ramen'), { label: 'ramen', group: '100' });
    assert.deepEqual(restaurants.find((tag) => tag.label === 'credit card'), { label: 'credit card', group: 'PAYMENT_KIND' });
    assert.deepEqual([...new Set(restaurants.map((tag) => tag.group))], ['100', '80', '60', '40', 'PAYMENT_KIND', 'PAYMENT']);
    for (const group of new Set(restaurants.map((tag) => tag.group))) assert.ok(TAG_GROUPS.restaurants[group], `no name for the group ${group}`);
    for (const kind of ['stores', 'bars', 'karaokes']) assert.ok(readTags(DEFAULT_SEEDERS_DIR, kind).length > 10, kind);
});

test('a score that has a scale stays inside it: the server refuses the others', () => {
    const edit = (fields) => ({ fields });
    assert.doesNotThrow(() => validateEdit(edit({ score_lunch: 4, score_date: 0 }), 'restaurants'));
    assert.throws(() => validateEdit(edit({ score_lunch: 5 }), 'restaurants'), /'score_lunch' must be a whole number from 0 to 4/);
    assert.throws(() => validateEdit(edit({ score_date: 3 }), 'restaurants'), /from 0 to 2/);
    assert.throws(() => validateEdit(edit({ score_food: -1 }), 'restaurants'), /from 0 to 3/);
    // A score without a written scale (the other kinds) keeps the range of its column
    assert.doesNotThrow(() => validateEdit(edit({ score_place: 9 }), 'bars'));
    assert.doesNotThrow(() => validateEdit(edit({ score: 9 }), 'karaokes'));
});

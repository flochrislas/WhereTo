// The pure part of the seeder editor (edit.js): the type of each key, the validation of an edit,
// and the mapping of a report's results to the places of the page. No I/O.
// See doc/11-data-freshness.md, section 9.

import { checkPlaceEdit, checkNewPlace } from './seeders.js';

// The keys of the four seeders, with the input the page offers and whether null is a value.
// The kinds share their key names (a store has no lunch_price, but the name means the same).
export const KEY_TYPES = {
    id: { type: 'fixed', nullable: false },
    name: { type: 'text', nullable: false },
    name_ja: { type: 'text', nullable: true },
    business_status: { type: 'status', nullable: true },
    google_place_id: { type: 'id', nullable: true },
    location: { type: 'text', nullable: false },
    area: { type: 'text', nullable: false },
    type: { type: 'text', nullable: false },
    points: { type: 'longtext', nullable: false },
    experience: { type: 'longtext', nullable: false },
    description: { type: 'longtext', nullable: false },
    visited: { type: 'boolean', nullable: false },
    visit_date: { type: 'datetime', nullable: true },
    google_maps_link: { type: 'url', nullable: true },
    tabelog_link: { type: 'url', nullable: true },
    official_website: { type: 'url', nullable: true },
    lunch_price: { type: 'number', nullable: true },
    score: { type: 'number', nullable: false },
    score_lunch: { type: 'number', nullable: false },
    score_place: { type: 'number', nullable: false },
    score_food: { type: 'number', nullable: false },
    score_price: { type: 'number', nullable: false },
    score_date: { type: 'number', nullable: false },
    score_mingling: { type: 'number', nullable: false },
};

// The range of the whole-number columns (PostgreSQL smallint and integer).
const SMALLINT = [-32768, 32767];
const INTEGER_RANGES = { lunch_price: [-2147483648, 2147483647] };

// The scale of each score, per kind: the word of each value from 0, so the last one is the highest
// score. The page reminds them next to the field. They are the words the site shows to its visitors
// (source/lang/en/scores.php: a test compares the two). Only the restaurants have written
// scales; the scores of the other kinds get no reminder.
export const SCORE_SCALES = {
    restaurants: {
        score_lunch: ['horrible', 'meh...', 'good', 'great', 'excellent'],
        score_food: ['poor', 'good', 'delicious', 'divine'],
        score_place: ['horrid', 'decent', 'very nice', 'fantastic'],
        score_price: ['overpriced', 'correct', 'great deal'],
        score_date: ['bad', 'decent', 'great'],
    },
};

// The names of the groups of tags (readTags of lib/seeders.js), per kind, for the tag picker of the
// page: the types of RestaurantTagsTableSeeder.php. A group without a name here is shown without one.
export const TAG_GROUPS = {
    restaurants: { 100: 'dishes', 80: 'countries', 60: 'features', 40: 'kinds of place', PAYMENT_KIND: 'kinds of payment', PAYMENT: 'payment methods' },
};

// The keys a block may lack: offered to every row (section 8: absent is their null).
export const OPTIONAL_KEYS = ['name_ja', 'business_status', 'google_place_id'];

// The type of a key; an unknown key takes the type of its value (text when null), and may be null.
export function keyType(key, value) {
    if (Object.hasOwn(KEY_TYPES, key)) return KEY_TYPES[key];
    if (typeof value === 'number') return { type: 'number', nullable: true };
    if (typeof value === 'boolean') return { type: 'boolean', nullable: true };
    return { type: 'text', nullable: true };
}

// The keys to offer for a kind: name, the optional keys, then every key its places use, in order of
// first appearance. Not the id: the editor gives it, nobody types it.
export function knownKeys(kind, places) {
    const keys = ['name', ...OPTIONAL_KEYS];
    for (const p of places) {
        if (p.kind !== kind) continue;
        for (const { key } of p.fields) if (key !== 'id' && !keys.includes(key)) keys.push(key);
    }
    return keys;
}

// The keys of the form of a new place: name, the optional keys, then the keys most places of the kind
// have (a key that a few blocks carry is added afterwards, like on any place).
export function templateKeys(kind, places) {
    const own = places.filter((p) => p.kind === kind);
    const usual = (key) => own.filter((p) => p.fields.some((f) => f.key === key)).length * 2 > own.length;
    return knownKeys(kind, places).filter((key) => key === 'name' || OPTIONAL_KEYS.includes(key) || usual(key));
}

const DATETIME_RE = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/;

// Checks the values of an edit against the type of their keys, then the low-level rules of the seeders.
// kind: of the place, for the scores that have a scale (SCORE_SCALES): 0 to the last value of the scale.
export function validateEdit(edit, kind) {
    for (const [key, value] of Object.entries(edit?.fields ?? {})) {
        const { type, nullable } = keyType(key, value);
        if (value === null) {
            if (!nullable) throw new Error(`'${key}' cannot be null`);
            continue;
        }
        if (type === 'number' && typeof value !== 'number') throw new Error(`'${key}' must be a number`);
        // The columns are whole numbers (smallint for the scores, integer for the price): PHP would lint
        // 40000 or 2.5, and the seeding would fail or round.
        const scale = Object.hasOwn(SCORE_SCALES[kind] ?? {}, key) ? SCORE_SCALES[kind][key] : null;
        const range = scale ? [0, scale.length - 1] : INTEGER_RANGES[key] ?? (key.startsWith('score') ? SMALLINT : null);
        if (range && (!Number.isInteger(value) || value < range[0] || value > range[1])) throw new Error(`'${key}' must be a whole number from ${range[0]} to ${range[1]}`);
        if (type === 'boolean' && typeof value !== 'boolean') throw new Error(`'${key}' must be true or false`);
        if (['text', 'longtext', 'datetime', 'url', 'status', 'id'].includes(type) && typeof value !== 'string') throw new Error(`'${key}' must be text`);
        // Kept as the text it is: no time zone, no Date object, the seconds included.
        if (type === 'datetime' && !DATETIME_RE.test(value)) throw new Error(`'${key}' must be YYYY-MM-DD HH:MM:SS`);
        if (type === 'url' && !/^https?:\/\/\S+$/.test(value)) throw new Error(`'${key}' must start with http:// or https://`);
    }
    checkPlaceEdit(edit);
}

// Checks a new place ({ fields, tags?, lat, lon }): the values like those of an edit, a name and
// coordinates, and only keys the kind already uses (a typing mistake must not become a column).
export function validateNewPlace(place, keys, kind) {
    const fields = place?.fields;
    if (typeof fields !== 'object' || fields === null || Array.isArray(fields)) throw new Error('fields must be an object');
    const unknown = Object.keys(fields).filter((key) => !keys.includes(key));
    if (unknown.length) throw new Error(`unexpected key '${unknown[0]}'`);
    validateEdit(place, kind);
    checkNewPlace(place);
}

// A names report carries its source (OpenStreetMap or Tabelog); a check report does not.
export const reportKind = (report) => (report.source ? 'names' : 'check');

// The text of a report in the page's selector, from its file name and header: the time of the
// run, the kinds, the type, the Tabelog pass and the check it was run on, partial.
// "2026-11-20 19:18  all  check + Tabelog (on the 2026-11-19 20:01 check)".
export function reportLabel(file, report) {
    const stamp = (name) => {
        const m = name.match(/^(\d{4}-\d{2}-\d{2})T(\d{2})(\d{2})-([a-z]+)/);
        return m ? { when: `${m[1]} ${m[2]}:${m[3]}`, kinds: m[4] } : null;
    };
    const own = stamp(file);
    const kind = reportKind(report);
    const parts = own ? [own.when, ...(kind === 'check' ? [own.kinds] : [])] : [file];
    let type = kind === 'names' && /^Tabelog/.test(report.source) ? 'names from Tabelog' : kind;
    if (report.tabelog) {
        const from = typeof report.tabelog.from === 'string' ? stamp(report.tabelog.from) : null;
        type += ` + Tabelog${from ? ` (on the ${from.when} check)` : ''}`;
    }
    if (report.partial) type += ', partial';
    return [...parts, type].join('  ');
}

// The key the reports identify a place by (the same as check, apply and names), to 6 decimals.
const placeKey = (p) => `${p.kind}|${p.name}|${Number(p.lat).toFixed(6)}|${Number(p.lon).toFixed(6)}`;

// Attaches each result of a report to the id of its place, once, by kind, name and coordinates
// (all three, always: a same-name place at another spot is another place, or this one moved since
// the report, and the report's buttons must not act on it). Two blocks with the same name and
// coordinates (a place seeded twice) both get the result. A result with no place goes to `unmatched`.
export function mapReport(report, places) {
    const byKey = new Map();
    for (const p of places) {
        const key = placeKey(p);
        if (!byKey.has(key)) byKey.set(key, []);
        byKey.get(key).push(p);
    }
    const byId = {};
    const unmatched = [];
    for (const r of report.results ?? []) {
        const found = byKey.get(placeKey(r)) ?? [];
        if (!found.length) unmatched.push(r);
        for (const p of found) byId[p.id] = r;
    }
    return { kind: reportKind(report), byId, unmatched };
}

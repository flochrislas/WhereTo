// Reads the four real seeders of the app (read-only) to prove the reader handles them.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { readAllSeeders, readAllSeedersFull, planPlaceAdd, planPlaceRemoval, parseSeederFull, KINDS, DEFAULT_SEEDERS_DIR } from '../lib/seeders.js';

test('the reader reads every place of the real seeders, with coordinates', () => {
    const places = readAllSeeders(DEFAULT_SEEDERS_DIR);
    const count = (kind) => places.filter((p) => p.kind === kind).length;
    assert.equal(count('restaurants'), 238);
    assert.equal(count('stores'), 48);
    assert.equal(count('bars'), 15);
    assert.equal(count('karaokes'), 4);
    for (const p of places) {
        assert.ok(Number.isFinite(p.lat) && Number.isFinite(p.lon), `${p.kind} ${p.name} has no coordinates`);
        assert.ok(p.lat > 35.6 && p.lat < 35.7 && p.lon > 139.6 && p.lon < 139.8, `${p.kind} ${p.name} is not in Shibuya`);
    }
});

// The id is the number in the addresses of the place: see lib/seeders.js, "The id of a place".
test('every place of the real seeders carries its id, as its first key, once per seeder', () => {
    const places = readAllSeedersFull(DEFAULT_SEEDERS_DIR);
    for (const p of places) assert.equal(p.fields[0].key, 'id', `${p.kind} ${p.name} has no id as its first key`);
    for (const kind of Object.keys(KINDS)) {
        const ids = places.filter((p) => p.kind === kind).map((p) => p.fields[0].value);
        assert.equal(new Set(ids).size, ids.length, kind);
    }
});

// In memory, on the real seeders: nothing is written.
test('regression: on every real seeder, the id of its last removed place is not given to a new one', () => {
    for (const [kind, name] of Object.entries(KINDS)) {
        const file = join(DEFAULT_SEEDERS_DIR, name);
        const text = readFileSync(file, 'utf8');
        const places = parseSeederFull(text, kind);
        const idOf = (p) => p.fields[0].value;
        const highest = places.reduce((a, b) => (idOf(b) > idOf(a) ? b : a));
        const record = Number(text.match(/public const HIGHEST_ID_GIVEN = (\d+);/)?.[1]);
        assert.ok(record >= idOf(highest), `${kind}: HIGHEST_ID_GIVEN is below the id of ${highest.name}`);
        const removed = planPlaceRemoval(file, kind, highest.index, text).after;
        const added = planPlaceAdd(file, kind, { fields: { name: 'A new venue' }, lat: 35.66, lon: 139.7 }, removed).after;
        assert.equal(idOf(parseSeederFull(added, kind).at(-1)), record + 1, kind);
        assert.equal(readFileSync(file, 'utf8'), text);
    }
});

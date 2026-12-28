// The seeder editor (tools/freshness/edit.js): the page's behaviour that the server tests cannot see.
// The server is started here, on a copy of the tool's fixtures, so the app does not need to run.
const { test, expect } = require('@playwright/test');
const { mkdtempSync, cpSync, mkdirSync, readFileSync, writeFileSync, copyFileSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const { pathToFileURL } = require('node:url');

const TOOL = join(__dirname, '..', '..', 'tools', 'freshness');
const FIXTURES = join(TOOL, 'test', 'fixtures');

let server;
let base;
let dir;
// What the server answers to an autofill: a test sets it (the real one reads Google Maps and Tabelog).
let lookup;

test.beforeEach(async () => {
  // A fresh copy of the seeders per test (the karaoke fixture stands in for the stores and the bars), and a server on a free port
  dir = mkdtempSync(join(tmpdir(), 'editor-'));
  const seeders = join(dir, 'seeders');
  cpSync(FIXTURES, seeders, { recursive: true });
  for (const kind of ['Stores', 'Bars']) copyFileSync(join(seeders, 'KaraokesTableSeeder.php'), join(seeders, `${kind}TableSeeder.php`));
  const { createEditorServer } = await import(pathToFileURL(join(TOOL, 'edit.js')).href); // an ES module from this CommonJS spec
  server = createEditorServer({ seedersDir: seeders, reportsDir: join(dir, 'reports'), repoRoot: dir, run: () => null, lookup: (links) => lookup(links) });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  base = `http://127.0.0.1:${server.address().port}`;
});
test.afterEach(() => new Promise(resolve => server.close(resolve)));

// An answer of the autofill, as lib/autofill.js makes it.
const found = (over = {}) => ({ fields: {}, lat: null, lon: null, coordinatesSource: null, tags: null, notes: [], ...over });

const seederPath = () => join(dir, 'seeders', 'RestaurantsTableSeeder.php');
const seeder = () => readFileSync(seederPath(), 'utf8');

test.describe('Seeder editor', () => {
  test('opens without a reports folder and saves a field on blur', async ({ page }) => {
    await page.goto(base + '/');
    await expect(page.locator('#count')).toHaveText('22 of 22');
    await page.locator('tr.row', { hasText: 'Hakata Furyu' }).click();
    const location = page.locator('tr.form [data-key="location"]');
    await location.fill('Shibuya, Dogenzaka');
    await location.press('Enter');
    await expect(page.locator('tr.form [data-key="location"] + .state')).toHaveText('saved');
    expect(seeder()).toContain("'location' => 'Shibuya, Dogenzaka',");
  });

  test('two queued edits and an outside change: the first gets 409, the second is never sent', async ({ page }) => {
    await page.goto(base + '/');
    await page.locator('tr.row', { hasText: 'Hakata Furyu' }).click();
    // Hold the first save, so the second one queues behind it
    let release;
    const held = new Promise(resolve => { release = resolve; });
    const sent = [];
    await page.route('**/api/places/restaurants/*', async route => {
      sent.push(JSON.parse(route.request().postData()));
      if (sent.length === 1) await held;
      await route.continue();
    });
    await page.locator('tr.form [data-key="location"]').fill('First');
    await page.locator('tr.form [data-key="location"]').press('Tab');
    await page.locator('tr.form [data-key="type"]').fill('Second');
    await page.locator('tr.form [data-key="type"]').press('Tab');
    await expect(page.locator('tr.form [data-key="type"] + .state')).toHaveText('saving…'); // queued, not sent
    // Meanwhile someone inserts a block at the top of the file in a text editor
    const text = seeder();
    const start = text.indexOf('        $resto = Restaurant::create([');
    const marker = "139.698468');";
    const end = text.indexOf(marker) + marker.length;
    const block = text.slice(start, end);
    writeFileSync(seederPath(), text.replace(block, block.replace("'Hakata Furyu'", "'Inserted'") + '\n\n' + block));
    release();
    await expect(page.locator('#notice')).toContainText('changed on disk');
    await expect(page.locator('#count')).toHaveText('23 of 23'); // reloaded: the inserted block is listed
    expect(sent.length).toBe(1); // the second edit was dropped, not sent with the new revision
    expect(seeder()).not.toContain("'type' => 'Second'");
    expect(seeder()).not.toContain("'location' => 'First'");
    // The form follows its place (now the second block), never the index, and says what was lost
    await expect(page.locator('tr.form [data-key="name"]')).toHaveValue('Hakata Furyu');
    await expect(page.locator('#notice')).toContainText('location = First');
    await expect(page.locator('#notice')).toContainText('type = Second');
    await expect(page.locator('tr.form [data-key="location"]')).toHaveValue('Shibuya'); // the value on disk, not the lost one
  });

  test('a score field of a restaurant reminds its scale, in both forms; the scores of the other kinds have none', async ({ page }) => {
    await page.goto(base + '/');
    await page.locator('tr.row', { hasText: 'Hakata Furyu' }).click();
    const lunch = page.locator('tr.form [data-key="score_lunch"]');
    await expect(page.locator('tr.form [data-scale-of="score_lunch"]')).toHaveText('0 horrible · 1 meh... · 2 good · 3 great · 4 excellent');
    await expect(page.locator('tr.form [data-scale-of="score_food"]')).toHaveText('0 poor · 1 good · 2 delicious · 3 divine');
    await expect(lunch).toHaveAttribute('min', '0');
    await expect(lunch).toHaveAttribute('max', '4');
    // The field still saves as before, with its message right after it
    await lunch.fill('4');
    await lunch.press('Enter');
    await expect(page.locator('tr.form [data-key="score_lunch"] + .state')).toHaveText('saved');
    expect(seeder()).toContain("'score_lunch' => 4,");
    // A value outside the scale is refused before anything is sent
    await lunch.fill('7');
    await lunch.press('Enter');
    await expect(page.locator('tr.form [data-key="score_lunch"] + .state')).toHaveText('must be a whole number from 0 to 4');
    expect(seeder()).toContain("'score_lunch' => 4,");
    // The price of a lunch is a number, not a score
    await expect(page.locator('tr.form [data-scale-of="lunch_price"]')).toHaveCount(0);

    // The form of a new restaurant has the reminders too; the one of a karaoke (a "score" without a written scale) none
    await page.locator('#kind').selectOption('restaurants');
    await page.getByRole('button', { name: 'Add a place' }).click();
    await expect(page.locator('#newPlace [data-scale-of="score_lunch"]')).toHaveText('0 horrible · 1 meh... · 2 good · 3 great · 4 excellent');
    await page.locator('#newPlace [data-new-kind]').selectOption('karaokes');
    await expect(page.locator('#newPlace [data-key="score"]')).toBeVisible();
    await expect(page.locator('#newPlace [data-scale-of]')).toHaveCount(0);
  });

  test('the tags of the kind are offered under the tags of a place: a click adds or removes one, and saves', async ({ page }) => {
    await page.goto(base + '/');
    await page.locator('tr.row', { hasText: 'Hakata Furyu' }).click();
    const picker = page.locator('tr.form .tagPicker');
    const tags = page.locator('tr.form [data-tags]');
    await expect(tags).toHaveValue('ramen, japanese');
    // The tags of the tag seeder, in their groups, named for the restaurants; those of the place are pressed
    await expect(picker.locator('.tagGroup')).toHaveCount(5);
    await expect(picker.locator('.tagGroup').first()).toContainText('dishes');
    await expect(picker.locator('.tagGroup').first().locator('button')).toHaveText(['ramen', 'pizza', 'pasta']);
    await expect(picker.locator('button[aria-pressed="true"]')).toHaveText(['ramen', 'japanese']);
    await expect(picker.locator('.unknownTags')).toBeHidden();

    // A click adds the tag at the end and saves at once
    await picker.getByRole('button', { name: 'pizza' }).click();
    await expect(tags).toHaveValue('ramen, japanese, pizza');
    await expect(page.locator('tr.form [data-tags] + .state')).toHaveText('saved');
    expect(seeder()).toContain("$resto->attachTags(['ramen', 'japanese', 'pizza']);");
    await expect(picker.getByRole('button', { name: 'pizza' })).toHaveAttribute('aria-pressed', 'true');
    // A second click removes it
    await picker.getByRole('button', { name: 'ramen' }).click();
    await expect(tags).toHaveValue('japanese, pizza');
    await expect(picker.getByRole('button', { name: 'ramen' })).toHaveAttribute('aria-pressed', 'false');
    await expect.poll(seeder).toContain("$resto->attachTags(['japanese', 'pizza']);");

    // A tag typed that the kind does not have is told (the site would drop it without a word); the picker follows the typing
    await tags.fill('japanese, sooba');
    await expect(picker.locator('.unknownTags')).toHaveText('Not a tag of the restaurants (the site ignores it): sooba');
    await expect(picker.locator('button[aria-pressed="true"]')).toHaveText(['japanese']);
  });

  test('the tag picker of a new place fills its tags without writing; a kind without tags has no picker', async ({ page }) => {
    await page.goto(base + '/');
    await page.locator('#kind').selectOption('restaurants');
    await page.getByRole('button', { name: 'Add a place' }).click();
    const form = page.locator('#newPlace');
    const before = seeder();
    await form.locator('.tagPicker').getByRole('button', { name: 'ramen' }).click();
    await form.locator('.tagPicker').getByRole('button', { name: 'VISA' }).click();
    await expect(form.locator('[data-tags]')).toHaveValue('ramen, VISA');
    await expect(form.locator('.tagPicker button[aria-pressed="true"]')).toHaveText(['ramen', 'VISA']);
    await form.locator('.tagPicker').getByRole('button', { name: 'ramen' }).click();
    await expect(form.locator('[data-tags]')).toHaveValue('VISA');
    expect(seeder()).toBe(before);
    // The fixtures have no tag seeder for the karaokes
    await form.locator('[data-new-kind]').selectOption('karaokes');
    await expect(form.locator('[data-tags]')).toBeVisible();
    await expect(form.locator('.tagPicker')).toHaveCount(0);
  });

  test('an emptied text key writes an empty string, an emptied score is refused', async ({ page }) => {
    await page.goto(base + '/');
    await page.locator('tr.row', { hasText: 'Hakata Furyu' }).click();
    await page.locator('tr.form [data-key="type"]').fill('');
    await page.locator('tr.form [data-key="type"]').press('Enter');
    await expect(page.locator('tr.form [data-key="type"] + .state')).toHaveText('saved');
    expect(seeder()).toContain("'type' => '',");
    const before = seeder();
    await page.locator('tr.form [data-key="score_food"]').fill('');
    await page.locator('tr.form [data-key="score_food"]').press('Enter');
    await expect(page.locator('tr.form [data-key="score_food"] + .state')).toHaveClass(/error/);
    await expect(page.locator('tr.form [data-key="score_food"] + .state')).toContainText('number');
    expect(seeder()).toBe(before);
    // lunch_price may be null: emptied, it is cleared
    await page.locator('tr.form [data-key="lunch_price"]').fill('');
    await page.locator('tr.form [data-key="lunch_price"]').press('Enter');
    await expect(page.locator('tr.form [data-key="lunch_price"] + .state')).toHaveText('saved');
    expect(seeder()).toContain("'lunch_price' => null,");
  });

  test('an edit made while the page reloads is refused, not sent', async ({ page }) => {
    await page.goto(base + '/');
    await page.locator('tr.row', { hasText: 'Hakata Furyu' }).click();
    // Someone inserts a block above, then the user presses Reload; the reports answer is held so the old form stays visible
    const text = seeder();
    const start = text.indexOf('        $resto = Restaurant::create([');
    const marker = "139.698468');";
    const block = text.slice(start, text.indexOf(marker) + marker.length);
    writeFileSync(seederPath(), text.replace(block, block.replace("'Hakata Furyu'", "'Inserted'") + '\n\n' + block));
    let release;
    const held = new Promise(resolve => { release = resolve; });
    await page.route('**/api/reports', async route => { await held; await route.continue(); });
    const sent = [];
    await page.route('**/api/places/restaurants/*', async route => { sent.push(route.request().postData()); await route.continue(); });
    await page.locator('#reload').click();
    await page.locator('tr.form [data-key="location"]').fill('During reload');
    await page.locator('tr.form [data-key="location"]').press('Enter');
    await expect(page.locator('tr.form [data-key="location"] + .state')).toContainText('reloading');
    release();
    await expect(page.locator('#count')).toHaveText('23 of 23');
    expect(sent.length).toBe(0);
    expect(seeder()).not.toContain('During reload');
  });

  test('an edit queued before a reload is dropped when the reload brings a changed seeder', async ({ page }) => {
    await page.goto(base + '/');
    await page.locator('tr.row', { hasText: 'Hakata Furyu' }).click();
    // A first save is held (it will be refused: not a URL); a location change queues behind it
    let release;
    const held = new Promise(resolve => { release = resolve; });
    const sent = [];
    await page.route('**/api/places/restaurants/*', async route => {
      sent.push(JSON.parse(route.request().postData()));
      if (sent.length === 1) await held;
      await route.continue();
    });
    await page.locator('tr.form [data-key="tabelog_link"]').fill('not a url');
    await page.locator('tr.form [data-key="tabelog_link"]').press('Tab');
    await page.locator('tr.form [data-key="location"]').fill('Queued before reload');
    await page.locator('tr.form [data-key="location"]').press('Tab');
    await expect(page.locator('tr.form [data-key="location"] + .state')).toHaveText('saving…');
    // Someone inserts a block above, and the user reloads before the first save comes back
    const text = seeder();
    const start = text.indexOf('        $resto = Restaurant::create([');
    const marker = "139.698468');";
    const block = text.slice(start, text.indexOf(marker) + marker.length);
    writeFileSync(seederPath(), text.replace(block, block.replace("'Hakata Furyu'", "'Inserted'") + '\n\n' + block));
    await page.locator('#reload').click();
    await expect(page.locator('#count')).toHaveText('23 of 23');
    release();
    await expect(page.locator('#notice')).toContainText('location = Queued before reload');
    expect(sent.length).toBe(1); // the queued edit was never sent with the new revision
    expect(seeder()).not.toContain('Queued before reload');
  });

  test('two reloads with a report selected are one reload, and saves stay refused until the rows are redrawn', async ({ page }) => {
    mkdirSync(join(dir, 'reports'));
    const result = { kind: 'restaurants', name: 'Hakata Furyu', lat: 35.658545, lon: 139.698468, verdict: 'operational', reason: 'open', google: { id: 'ChIJx', name: 'Furyu', address: 'Tokyo', status: 'OPERATIONAL' }, distance: 2 };
    writeFileSync(join(dir, 'reports', '2026-11-18T0930-all.json'), JSON.stringify({ date: '2026-11-18', results: [result] }));
    await page.goto(base + '/');
    await page.locator('#report').selectOption('2026-11-18T0930-all.json');
    await expect(page.locator('tr.row', { hasText: 'Hakata Furyu' })).toContainText('operational');
    await page.locator('tr.row', { hasText: 'Hakata Furyu' }).click();
    // The report answer is held: a reload installs the places and waits for it before redrawing
    let release;
    const held = new Promise(resolve => { release = resolve; });
    let reportRequests = 0;
    await page.route('**/api/reports/*', async route => { reportRequests++; await held; await route.continue(); });
    const sent = [];
    await page.route('**/api/places/restaurants/*', async route => { sent.push(route.request().postData()); await route.continue(); });
    await page.locator('#reload').click();
    await page.locator('#reload').click();
    await expect.poll(() => reportRequests).toBe(1); // one reload in flight, not two
    await page.locator('tr.form [data-key="location"]').fill('During two reloads');
    await page.locator('tr.form [data-key="location"]').press('Enter');
    await expect(page.locator('tr.form [data-key="location"] + .state')).toContainText('reloading');
    release();
    await expect(page.locator('tr.row', { hasText: 'Hakata Furyu' })).toContainText('operational');
    expect(reportRequests).toBe(1);
    expect(sent.length).toBe(0);
    expect(seeder()).not.toContain('During two reloads');
  });

  test('a reload whose report fetch fails still redraws the rows, and the form follows its place', async ({ page }) => {
    mkdirSync(join(dir, 'reports'));
    const result = { kind: 'restaurants', name: 'Hakata Furyu', lat: 35.658545, lon: 139.698468, verdict: 'operational', reason: 'open', google: { id: 'ChIJx', name: 'Furyu', address: 'Tokyo', status: 'OPERATIONAL' }, distance: 2 };
    writeFileSync(join(dir, 'reports', '2026-11-18T0930-all.json'), JSON.stringify({ date: '2026-11-18', results: [result] }));
    await page.goto(base + '/');
    await page.locator('#report').selectOption('2026-11-18T0930-all.json');
    await page.locator('tr.row', { hasText: 'Hakata Furyu' }).click();
    // A block is inserted above, and the report answer fails during the reload
    const text = seeder();
    const start = text.indexOf('        $resto = Restaurant::create([');
    const marker = "139.698468');";
    const block = text.slice(start, text.indexOf(marker) + marker.length);
    writeFileSync(seederPath(), text.replace(block, block.replace("'Hakata Furyu'", "'Inserted'") + '\n\n' + block));
    await page.route('**/api/reports/*', route => route.fulfill({ status: 500, contentType: 'application/json', body: '{"error":"report broken"}' }));
    await page.locator('#reload').click();
    await expect(page.locator('#count')).toHaveText('23 of 23');
    await expect(page.locator('#notice')).toContainText('report broken');
    await expect(page.locator('tr.form [data-key="name"]')).toHaveValue('Hakata Furyu');
    await page.locator('tr.form [data-key="location"]').fill('After a failed report');
    await page.locator('tr.form [data-key="location"]').press('Enter');
    await expect(page.locator('tr.form [data-key="location"] + .state')).toHaveText('saved');
    const after = seeder();
    const furyu = after.slice(after.indexOf("'name' => 'Hakata Furyu'"), after.indexOf("'name' => 'Hakata Furyu'") + 200);
    expect(furyu).toContain("'location' => 'After a failed report'");
    const inserted = after.slice(after.indexOf("'name' => 'Inserted'"), after.indexOf("'name' => 'Inserted'") + 200);
    expect(inserted).toContain("'location' => 'Shibuya'");
  });

  test('coordinates need two numbers; an explicit zero is one', async ({ page }) => {
    await page.goto(base + '/');
    await page.locator('tr.row', { hasText: 'Hakata Furyu' }).click();
    const before = seeder();
    const coords = page.locator('tr.form [data-coords]');
    await coords.fill('35.65,');
    await coords.press('Enter');
    await expect(page.locator('tr.form [data-coords] + .state')).toContainText('two numbers');
    expect(seeder()).toBe(before);
    await coords.fill('35.65, 0');
    await coords.press('Enter');
    await expect(page.locator('tr.form [data-coords] + .state')).toHaveText('saved');
    expect(seeder()).toContain("fillCoordinatesFromString('35.65, 0');");
  });

  test('a report button takes its value from the report, apostrophe included', async ({ page }) => {
    mkdirSync(join(dir, 'reports'));
    const result = { kind: 'restaurants', name: 'Hakata Furyu', lat: 35.658545, lon: 139.698468, match: 'matched', nameJa: "博多風龍 'テスト'", element: 'node/1', elementName: "博多風龍 'テスト'", distance: 3, reason: 'exact English name' };
    writeFileSync(join(dir, 'reports', '2026-11-19T2000-names.json'), JSON.stringify({ date: '2026-11-19', source: 'OpenStreetMap', results: [result] }));
    await page.goto(base + '/');
    await page.locator('#report').selectOption('2026-11-19T2000-names.json');
    const row = page.locator('tr.row', { hasText: 'Hakata Furyu' });
    await row.getByRole('button', { name: 'Use this name' }).click();
    await expect(row.locator('td').nth(2)).toHaveText("博多風龍 'テスト'");
    expect(seeder()).toContain("'name_ja' => '博多風龍 \\'テスト\\'',");
  });

  test('a place moved after the report was loaded loses the report buttons, a renamed one keeps them', async ({ page }) => {
    mkdirSync(join(dir, 'reports'));
    const result = { kind: 'restaurants', name: 'Hakata Furyu', lat: 35.658545, lon: 139.698468, verdict: 'closed_permanently', reason: 'Google says permanently closed', google: { id: 'ChIJx', name: 'Furyu', address: 'Tokyo', status: 'CLOSED_PERMANENTLY' }, distance: 2 };
    writeFileSync(join(dir, 'reports', '2026-11-18T0930-all.json'), JSON.stringify({ date: '2026-11-18', results: [result] }));
    await page.goto(base + '/');
    await page.locator('#report').selectOption('2026-11-18T0930-all.json');
    const row = page.locator('tr.row[data-id="restaurants/0"]');
    await row.locator('td').first().click();
    const form = page.locator('tr.form');
    // A new name: the same spot, the verdict still stands
    await form.locator('[data-key="name"]').fill('Hakata Fūryū');
    await form.locator('[data-key="name"]').blur();
    await expect(form.locator('[data-key="name"] + .state')).toHaveText('saved');
    await expect(row.getByRole('button', { name: 'Keep id' })).toBeVisible();
    // New coordinates: the verdict was for the old ones
    await form.locator('[data-coords]').fill('35.66, 139.70');
    await form.locator('[data-coords]').blur();
    await expect(form.locator('[data-coords] + .state')).toHaveText('saved');
    await expect(row.locator('td.report')).toHaveText(/moved since the report/);
    await expect(row.locator('td.report button')).toHaveCount(0);
    await expect(form).toBeVisible(); // the open form was not rebuilt
  });

  test('a report button clicked while the move of the place is still being saved writes nothing', async ({ page }) => {
    mkdirSync(join(dir, 'reports'));
    const result = { kind: 'restaurants', name: 'Hakata Furyu', lat: 35.658545, lon: 139.698468, verdict: 'closed_permanently', reason: 'Google says permanently closed', google: { id: 'ChIJx', name: 'Furyu', address: 'Tokyo', status: 'CLOSED_PERMANENTLY' }, distance: 2 };
    writeFileSync(join(dir, 'reports', '2026-11-18T0930-all.json'), JSON.stringify({ date: '2026-11-18', results: [result] }));
    await page.goto(base + '/');
    await page.locator('#report').selectOption('2026-11-18T0930-all.json');
    const row = page.locator('tr.row[data-id="restaurants/0"]');
    await row.locator('td').first().click();
    // The move is held on its way to the server, so the click on Closed finds it pending.
    let patches = 0;
    await page.route('**/api/places/**', async (route) => {
      patches += 1;
      await new Promise((resolve) => setTimeout(resolve, 400));
      await route.continue();
    });
    await page.locator('tr.form [data-coords]').fill('35.66, 139.70');
    await row.getByRole('button', { name: 'Closed', exact: true }).click(); // leaves the input: the move is sent, the closure queued
    await expect(row.locator('td.report')).toHaveText(/moved since the report/);
    await page.waitForTimeout(600); // the time a second PATCH would take
    expect(patches).toBe(1);
    expect(seeder()).toContain("fillCoordinatesFromString('35.66, 139.7')");
    expect(seeder()).toContain("'business_status' => 'CLOSED_PERMANENTLY',\n            'google_place_id' => 'ChIJclosedKindenmaru'"); // Kindenmaru's, the only one
    expect(seeder().match(/CLOSED_PERMANENTLY/g)).toHaveLength(1);
  });

  test('a long text that starts with a newline keeps it when the text is edited', async ({ page }) => {
    writeFileSync(seederPath(), seeder().replace("'points' => 'A line with", "'points' => '\nA line with"));
    await page.goto(base + '/');
    await page.locator('tr.row[data-id="restaurants/0"] td').first().click();
    const points = page.locator('tr.form [data-key="points"]');
    await expect(points).toHaveValue(/^\nA line with/);
    await points.press('Control+End');
    await points.pressSequentially(' More.');
    await points.blur();
    await expect(page.locator('tr.form [data-key="points"] + .state')).toHaveText('saved');
    expect(seeder()).toContain("'points' => '\nA line with \\'quotes\\', commas, and => arrows inside. More.',");
  });

  test('a new place is created from the form, written at the end of its seeder, and opened', async ({ page }) => {
    await page.goto(base + '/');
    await page.locator('#kind').selectOption('restaurants');
    await page.getByRole('button', { name: 'Add a place' }).click();
    const form = page.locator('#newPlace');
    await expect(form.locator('[data-new-kind]')).toHaveValue('restaurants'); // the kind of the filter
    await expect(form.locator('[data-key="score_food"]')).toHaveValue('0');
    await form.locator('[data-key="name"]').fill("Menya d'Or");
    await form.locator('[data-key="location"]').fill('Shibuya');
    await form.locator('[data-key="type"]').fill('Ramen');
    await form.locator('[data-key="points"]').fill('Rich broth.\nLong queue.');
    await expect(form.locator('[data-key="visited"]')).toBeChecked(); // visited by default
    await form.locator('[data-key="score_lunch"]').fill('3');
    await form.locator('[data-tags]').fill('ramen, japanese');
    await form.locator('[data-coords]').fill('35.6601, 139.7002, 17z');
    const before = seeder();
    await form.getByRole('button', { name: 'Create' }).click();

    await expect(page.locator('#done')).toHaveText(/Added "Menya d'Or" to the restaurants, line \d+\./);
    await expect(form).toBeHidden();
    await expect(page.locator('#count')).toHaveText('14 of 23');
    // The new row is open, ready for the keys the form did not have
    await expect(page.locator('tr.form[data-id="restaurants/13"] [data-key="name"]')).toHaveValue("Menya d'Or");
    const text = seeder();
    expect(text.startsWith(before.slice(0, before.indexOf('        /*\n        ///AAA///')))).toBe(true); // everything above is untouched
    expect(text).toContain([
      '        $resto = Restaurant::create([',
      "            'name' => 'Menya d\\'Or',",
      "            'location' => 'Shibuya',",
      "            'type' => 'Ramen',",
      "            'lunch_price' => null,",
      "            'points' => 'Rich broth.",
      "Long queue.',",
      "            'visited' => true,",
    ].join('\n'));
    expect(text).toContain("            'score_lunch' => 3,\n            'score_food' => 0,\n        ]);\n        $resto->attachTags(['ramen', 'japanese']);\n        $resto->fillCoordinatesFromString('35.6601, 139.7002');");
    expect(text).not.toContain("'name_ja' => null"); // an empty optional key gets no line

    // The new place is edited like any other
    const nameJa = page.locator('tr.form [data-add]');
    await nameJa.selectOption('name_ja');
    await page.locator('tr.form [data-key="name_ja"]').fill('麺屋ドール');
    await page.locator('tr.form [data-key="name_ja"]').press('Enter');
    await expect(page.locator('tr.form [data-key="name_ja"] + .state')).toHaveText('saved');
    expect(seeder()).toContain("'name' => 'Menya d\\'Or',\n            'name_ja' => '麺屋ドール',");
  });

  test('a place created while a block is inserted above opens the new place, not the one at its old position', async ({ page }) => {
    await page.goto(base + '/');
    await page.locator('#kind').selectOption('restaurants');
    await page.getByRole('button', { name: 'Add a place' }).click();
    const form = page.locator('#newPlace');
    await form.locator('[data-key="name"]').fill('Late Ramen');
    await form.locator('[data-coords]').fill('35.6601, 139.7002');
    // Between the write and the reload of the page, someone inserts a block at the top of the file
    await page.route('**/api/places/restaurants', async (route) => {
      const response = await route.fetch();
      const text = seeder();
      const start = text.indexOf('        $resto = Restaurant::create([');
      const marker = "139.698468');";
      const block = text.slice(start, text.indexOf(marker) + marker.length);
      writeFileSync(seederPath(), text.replace(block, block.replace("'Hakata Furyu'", "'Inserted'") + '\n\n' + block));
      await route.fulfill({ response });
    });
    await form.getByRole('button', { name: 'Create' }).click();

    await expect(page.locator('#done')).toHaveText(/Added "Late Ramen" to the restaurants, line \d+\./);
    await expect(page.locator('#count')).toHaveText('15 of 24');
    // The answer said restaurants/13, which is now the place that was last before; the new one is 14
    await expect(page.locator('tr.form')).toHaveCount(1);
    await expect(page.locator('tr.form[data-id="restaurants/14"] [data-key="name"]')).toHaveValue('Late Ramen');
  });

  test('a new place with a wrong field is not sent; the form keeps what was typed when the kind changes', async ({ page }) => {
    let posts = 0;
    await page.route('**/api/places/*', (route) => { if (route.request().method() === 'POST') posts++; return route.continue(); });
    await page.goto(base + '/');
    await page.getByRole('button', { name: 'Add a place' }).click();
    const form = page.locator('#newPlace');
    const before = seeder();
    await form.locator('[data-key="score_food"]').fill('');
    await form.getByRole('button', { name: 'Create' }).click();
    await expect(form.locator('[data-key="name"] + .state')).toHaveText('a place needs a name');
    await expect(form.locator('[data-key="score_food"] + .state')).toHaveText('must be a number');
    await expect(form.locator('[data-coords] + .state')).toHaveText('two numbers: lat, lon');
    await expect(form.locator('.actions .state')).toHaveText('not created: see the fields in red');
    expect(posts).toBe(0);

    // Another kind: its own keys, the typed values kept
    await form.locator('[data-key="name"]').fill('Big Echo');
    await form.locator('[data-coords]').fill('35.66, 139.70');
    await form.locator('[data-new-kind]').selectOption('karaokes');
    await expect(form.locator('[data-key="name"]')).toHaveValue('Big Echo');
    await expect(form.locator('[data-coords]')).toHaveValue('35.66, 139.70');
    await expect(form.locator('[data-key="lunch_price"]')).toHaveCount(0);

    // A server refusal (the same name at the same spot) is shown, the form stays
    await form.locator('[data-key="name"]').fill('Karaoke-kan');
    const kan = JSON.parse(await (await page.request.get(base + '/api/places')).text()).places.find((p) => p.kind === 'karaokes' && p.name === 'Karaoke-kan');
    await form.locator('[data-coords]').fill(`${kan.lat}, ${kan.lon}`);
    for (const score of await form.locator('input[type=number]').all()) if (!(await score.inputValue())) await score.fill('1');
    await form.getByRole('button', { name: 'Create' }).click();
    await expect(form.locator('.actions .state')).toHaveText(/already in karaokes/);
    await expect(form).toBeVisible();
    expect(seeder()).toBe(before);

    await form.getByRole('button', { name: 'Cancel' }).click();
    await expect(form).toBeHidden();
  });

  test('deleting a place asks first, naming it; refused, nothing changes; accepted, its block goes', async ({ page }) => {
    await page.goto(base + '/');
    await page.locator('tr.row', { hasText: 'Go Go Curry' }).click();
    const before = seeder();

    let warning = '';
    page.once('dialog', (dialog) => { warning = dialog.message(); return dialog.dismiss(); });
    await page.getByRole('button', { name: 'Delete this place…' }).click();
    expect(warning).toContain('Delete "Go Go Curry" from the restaurants?');
    expect(warning).toContain('line 64');
    expect(warning).toContain('business_status');
    expect(seeder()).toBe(before);
    await expect(page.locator('#count')).toHaveText('22 of 22');

    page.once('dialog', (dialog) => dialog.accept());
    await page.getByRole('button', { name: 'Delete this place…' }).click();
    await expect(page.locator('#done')).toHaveText('Deleted "Go Go Curry" from the restaurants (it was at line 64).');
    await expect(page.locator('#count')).toHaveText('21 of 21');
    await expect(page.locator('tr.row', { hasText: 'Go Go Curry' })).toHaveCount(0);
    await expect(page.locator('tr.form')).toHaveCount(0);
    const text = seeder();
    expect(text).not.toContain('Go Go Curry');
    expect(text).not.toContain('35.657333');
    expect(text.split('\n')).toHaveLength(before.split('\n').length - 16);

    // The place that took its position is the one the page now edits there
    await page.locator('tr.row[data-id="restaurants/2"] td').first().click();
    await expect(page.locator('tr.form [data-key="name"]')).toHaveValue("Mc Donald's");
    await page.locator('tr.form [data-key="location"]').fill('Shibuya, Center Gai');
    await page.locator('tr.form [data-key="location"]').press('Enter');
    await expect(page.locator('tr.form [data-key="location"] + .state')).toHaveText('saved');
    expect(seeder().match(/Shibuya, Center Gai/g)).toHaveLength(1);
    expect(seeder()).toContain("'name' => 'Mc Donald\\'s',\n            'location' => 'Shibuya, Center Gai',");
  });

  test('a delete on a seeder that changed outside removes nothing and reloads', async ({ page }) => {
    await page.goto(base + '/');
    await page.locator('tr.row', { hasText: 'Go Go Curry' }).click();
    writeFileSync(seederPath(), seeder().replace("'name' => 'Hakata Furyu'", "'name' => 'Hakata Furyu 2'"));
    const changed = seeder();
    page.once('dialog', (dialog) => dialog.accept());
    await page.getByRole('button', { name: 'Delete this place…' }).click();
    await expect(page.locator('#notice')).toHaveText(/the seeder changed on disk.*Nothing was changed/);
    expect(seeder()).toBe(changed);
    await expect(page.locator('tr.row', { hasText: 'Hakata Furyu 2' })).toHaveCount(1);
    await expect(page.locator('tr.row', { hasText: 'Go Go Curry' })).toHaveCount(1);
  });

  test('autofill of a new place fills the empty fields only, and writes nothing until Create', async ({ page }) => {
    const asked = [];
    lookup = async (links) => {
      asked.push(links);
      return found({
        fields: { name: { value: 'Menya', source: 'Google Maps' }, name_ja: { value: '麺屋', source: 'Tabelog' }, location: { value: 'Shibuya, Dogenzaka', source: 'Tabelog' }, type: { value: 'Ramen', source: 'Tabelog' }, area: { value: 'Shibuya', source: 'Tabelog' }, tabelog_link: { value: 'https://tabelog.com/tokyo/A1303/A130301/13000001/', source: 'Tabelog search' }, google_place_id: { value: 'ChIJnew', source: 'Google Maps link' } },
        lat: 35.6601, lon: 139.7002, coordinatesSource: 'Google Maps',
        tags: { list: ['ramen', 'credit card', 'VISA'], added: ['credit card', 'VISA'], removed: [] },
        notes: ['Tabelog: no type known for the cuisine x'],
      });
    };
    await page.goto(base + '/');
    await page.locator('#kind').selectOption('restaurants');
    await page.getByRole('button', { name: 'Add a place' }).click();
    const form = page.locator('#newPlace');
    const before = seeder();
    // No link: nothing is asked
    await form.getByRole('button', { name: 'Autofill from the links' }).click();
    await expect(form.locator('.actions .state')).toHaveText('enter a Google Maps link or a Tabelog link first');
    expect(asked).toHaveLength(0);

    await form.locator('[data-key="google_maps_link"]').fill('https://www.google.com/maps/place/Menya/@35.6601,139.7002,17z');
    await form.locator('[data-key="type"]').fill('Noodles');
    await form.locator('[data-key="name_ja"]').fill(' ');
    await form.locator('[data-tags]').fill('ramen');
    await form.getByRole('button', { name: 'Autofill from the links' }).click();
    await expect(form.locator('.actions .state')).toHaveText('filled: check, then Create');
    // The names of the form go with the links: the words of the search of Tabelog
    expect(asked).toEqual([{ kind: 'restaurants', googleMapsLink: 'https://www.google.com/maps/place/Menya/@35.6601,139.7002,17z', tabelogLink: '', tags: ['ramen'], needName: true, name: '', nameJa: '' }]);
    await expect(form.locator('[data-key="tabelog_link"]')).toHaveValue('https://tabelog.com/tokyo/A1303/A130301/13000001/');
    await expect(form.locator('[data-key="google_place_id"]')).toHaveValue('ChIJnew');
    await expect(form.locator('[data-key="name"]')).toHaveValue('Menya');
    await expect(form.locator('[data-key="name_ja"]')).toHaveValue('麺屋');
    await expect(form.locator('[data-key="location"]')).toHaveValue('Shibuya, Dogenzaka');
    await expect(form.locator('[data-key="type"]')).toHaveValue('Noodles'); // typed: kept
    await expect(form.locator('[data-tags]')).toHaveValue('ramen, credit card, VISA');
    await expect(form.locator('[data-coords]')).toHaveValue('35.6601, 139.7002');
    await expect(form.locator('.autofill')).toContainText('Filled: name (Google Maps); name_ja (Tabelog); location (Tabelog); tabelog_link (Tabelog search); google_place_id (Google Maps link); coordinates (Google Maps); tags + credit card, VISA.');
    await expect(form.locator('.autofill')).toContainText('type kept: Tabelog says "Ramen".');
    await expect(form.locator('.autofill')).toContainText('area has no field in this form: Tabelog says "Shibuya".'); // a key of the karaokes
    await expect(form.locator('.autofill')).toContainText('Tabelog: no type known for the cuisine x.');
    expect(seeder()).toBe(before);

    // Another id in the form than the one of the link: kept, and not worth a line (an old link has an older id)
    await form.locator('[data-key="google_place_id"]').fill('ChIJfromCheck');
    await form.getByRole('button', { name: 'Autofill from the links' }).click();
    await expect(form.locator('.autofill')).toContainText('Filled: tags + credit card, VISA.');
    await expect(form.locator('.autofill')).not.toContainText('google_place_id');
    await expect(form.locator('[data-key="google_place_id"]')).toHaveValue('ChIJfromCheck');

    await form.getByRole('button', { name: 'Create' }).click();
    await expect(page.locator('#done')).toHaveText(/Added "Menya" to the restaurants/);
    const text = seeder();
    expect(text).toContain("'name' => 'Menya',\n            'name_ja' => '麺屋',\n            'google_place_id' => 'ChIJfromCheck',\n            'location' => 'Shibuya, Dogenzaka',\n            'type' => 'Noodles',");
    expect(text).toContain("'tabelog_link' => 'https://tabelog.com/tokyo/A1303/A130301/13000001/',");
    expect(text).toContain("$resto->attachTags(['ramen', 'credit card', 'VISA']);\n        $resto->fillCoordinatesFromString('35.6601, 139.7002');");
  });

  test('autofill of a listed place saves what was empty in one edit, and tells what it kept', async ({ page }) => {
    lookup = async () => found({
      fields: { name: { value: 'HAKATA FURYU', source: 'Google Maps' }, name_ja: { value: '博多風龍', source: 'Tabelog' }, type: { value: 'Ramen', source: 'Tabelog' }, tabelog_link: { value: 'https://tabelog.com/x/', source: 'nobody' } },
      lat: 35.7, lon: 139.8, coordinatesSource: 'Google Maps',
      tags: { list: ['ramen', 'japanese', 'e-money'], added: ['e-money'], removed: [] },
    });
    await page.goto(base + '/');
    await page.locator('tr.row', { hasText: 'Hakata Furyu' }).click();
    const sent = [];
    await page.route('**/api/places/restaurants/*', async route => { sent.push(JSON.parse(route.request().postData())); await route.continue(); });
    await page.getByRole('button', { name: 'Autofill from the links' }).click();
    const notes = page.locator('tr.form .autofill');
    await expect(notes).toContainText('Filled: name_ja (Tabelog); tabelog_link (nobody); tags + e-money.');
    await expect(notes).toContainText('name kept: Google Maps says "HAKATA FURYU".');
    await expect(notes).toContainText('coordinates kept: Google Maps says 35.7, 139.8.');
    expect(sent).toHaveLength(1);
    expect(sent[0].fields).toEqual({ name_ja: '博多風龍', tabelog_link: 'https://tabelog.com/x/' }); // the null link counts as empty; the name and the type have a value
    expect(sent[0].tags).toEqual(['ramen', 'japanese', 'e-money']);
    // The form is drawn again with what was saved, name_ja included (its line did not exist)
    await expect(page.locator('tr.form [data-key="name_ja"]')).toHaveValue('博多風龍');
    // The row of the list too
    await expect(page.locator('tr.row[data-id="restaurants/0"] td[lang="ja"]')).toHaveText('博多風龍');
    await expect(page.locator('tr.row[data-id="restaurants/0"]')).toContainText('ramen, japanese, e-money');
    const text = seeder();
    expect(text).toContain("'name' => 'Hakata Furyu',\n            'name_ja' => '博多風龍',");
    expect(text).toContain("$resto->attachTags(['ramen', 'japanese', 'e-money']);\n        $resto->fillCoordinatesFromString('35.658545, 139.698468');");

    // Nothing new the second time: nothing is sent
    lookup = async () => found({ fields: { name_ja: { value: '博多風龍', source: 'Tabelog' } } });
    await page.getByRole('button', { name: 'Autofill from the links' }).click();
    await expect(page.locator('tr.form .autofill')).toHaveText('Nothing to fill: the links say nothing new.');
    expect(sent).toHaveLength(1);
    // Another row: the line of the autofill does not follow
    await page.locator('tr.row', { hasText: 'Hakata Furyu' }).click();
    await page.locator('tr.row', { hasText: 'Hakata Furyu' }).click();
    await expect(page.locator('tr.form .autofill')).toHaveText('');
  });

  test('autofill of a place that changed while the links were read saves nothing', async ({ page }) => {
    let release;
    const held = new Promise(resolve => { release = resolve; });
    lookup = async () => { await held; return found({ fields: { name_ja: { value: '博多風龍', source: 'Tabelog' } }, tags: { list: ['ramen', 'japanese', 'e-money'], added: ['e-money'], removed: [] } }); };
    await page.goto(base + '/');
    await page.locator('tr.row', { hasText: 'Hakata Furyu' }).click();
    const button = page.getByRole('button', { name: 'Autofill from the links' });
    await button.click();
    await expect(button).toBeDisabled();
    // Meanwhile the tags the answer was made from are changed in the form
    await page.locator('tr.form [data-tags]').fill('ramen');
    await page.locator('tr.form [data-tags]').press('Enter');
    await expect(page.locator('tr.form [data-tags] + .state')).toHaveText('saved');
    release();
    await expect(page.locator('tr.form .actions .state').first()).toHaveText('the place changed meanwhile: try again');
    await expect(button).toBeEnabled();
    expect(seeder()).not.toContain('博多風龍');
    expect(seeder()).toContain("$resto->attachTags(['ramen']);\n        $resto->fillCoordinatesFromString('35.658545, 139.698468');");
  });

  test('autofill answers about the names it searched Tabelog with: a name corrected meanwhile', async ({ page }) => {
    let release;
    let held = new Promise(resolve => { release = resolve; });
    lookup = async () => { await held; return found({ fields: { tabelog_link: { value: 'https://tabelog.com/x/', source: 'Tabelog search' }, type: { value: 'Ramen', source: 'Tabelog' } } }); };
    await page.goto(base + '/');
    // The form of a new place: the Japanese name is corrected while Tabelog is searched for the old one
    await page.getByRole('button', { name: 'Add a place' }).click();
    const form = page.locator('#newPlace');
    await form.locator('[data-key="google_maps_link"]').fill('https://www.google.com/maps/place/Old');
    await form.locator('[data-key="name_ja"]').fill('古い');
    await form.getByRole('button', { name: 'Autofill from the links' }).click();
    await form.locator('[data-key="name_ja"]').fill('新しい');
    release();
    await expect(form.locator('.actions .state')).toHaveText('a name changed meanwhile: try again');
    await expect(form.locator('[data-key="tabelog_link"]')).toHaveValue('');
    await form.getByRole('button', { name: 'Cancel' }).click();

    // The form of a listed place: the name is being corrected, not saved yet; nothing is written
    held = new Promise(resolve => { release = resolve; });
    await page.locator('tr.row', { hasText: 'Hakata Furyu' }).click();
    const button = page.locator('tr.form').getByRole('button', { name: 'Autofill from the links' });
    await button.click();
    await expect(button).toBeDisabled();
    await page.locator('tr.form [data-key="name"]').fill('Hakata Ikkousha');
    release();
    await expect(page.locator('tr.form .actions .state').first()).toHaveText('the place changed meanwhile: try again');
    expect(seeder()).not.toContain('https://tabelog.com/x/');
  });

  test('autofill answers about the links it was asked: a link corrected meanwhile, a text being typed', async ({ page }) => {
    let release;
    let held = new Promise(resolve => { release = resolve; });
    lookup = async () => { await held; return found({ fields: { name: { value: 'Old', source: 'Google Maps' }, name_ja: { value: '古い', source: 'Tabelog' }, tabelog_link: { value: 'https://tabelog.com/x/', source: 'nobody' } } }); };
    await page.goto(base + '/');
    // The form of a new place: the link is corrected while the old one is read
    await page.getByRole('button', { name: 'Add a place' }).click();
    const form = page.locator('#newPlace');
    await form.locator('[data-key="google_maps_link"]').fill('https://www.google.com/maps/place/Old');
    await form.getByRole('button', { name: 'Autofill from the links' }).click();
    await form.locator('[data-key="google_maps_link"]').fill('https://www.google.com/maps/place/New');
    release();
    await expect(form.locator('.actions .state')).toHaveText('a link changed meanwhile: try again');
    await expect(form.locator('[data-key="name"]')).toHaveValue('');
    await form.getByRole('button', { name: 'Cancel' }).click();

    // The form of a listed place: the same, and nothing is saved
    held = new Promise(resolve => { release = resolve; });
    await page.locator('tr.row', { hasText: 'Hakata Furyu' }).click();
    const sent = [];
    await page.route('**/api/places/restaurants/*', async route => { sent.push(JSON.parse(route.request().postData())); await route.continue(); });
    const button = page.locator('tr.form').getByRole('button', { name: 'Autofill from the links' });
    await button.click();
    await expect(button).toBeDisabled();
    await page.locator('tr.form [data-key="google_maps_link"]').fill('https://www.google.com/maps/place/1');
    await page.locator('tr.form [data-key="google_maps_link"]').press('Enter');
    await expect(page.locator('tr.form [data-key="google_maps_link"] + .state')).toHaveText('saved');
    release();
    await expect(page.locator('tr.form .actions .state').first()).toHaveText('the place changed meanwhile: try again');
    expect(sent).toHaveLength(1); // the link, not the autofill
    expect(seeder()).not.toContain('古い');

    // A text being typed in the form when the autofill is saved stays, and the new line appears
    held = new Promise(resolve => { release = resolve; });
    await button.click();
    await expect(button).toBeDisabled();
    await page.locator('tr.form [data-key="points"]').fill('Typing…');
    release();
    await expect(page.locator('tr.form .autofill')).toContainText('Filled: name_ja (Tabelog); tabelog_link (nobody).');
    await expect(page.locator('tr.form [data-key="points"]')).toHaveValue('Typing…');
    await expect(page.locator('tr.form [data-key="points"]')).toBeFocused();
    await expect(page.locator('tr.form [data-key="name_ja"]')).toHaveValue('古い');
    await expect(page.locator('tr.form [data-key="tabelog_link"]')).toHaveValue('https://tabelog.com/x/');
    await expect(page.locator('tr.form [data-add] option', { hasText: /^name_ja$/ })).toHaveCount(0);
    expect(seeder()).toContain("'name_ja' => '古い',");
    expect(seeder()).not.toContain('Typing…');
  });

  test('autofill writes nothing over a link being typed, nor after a correction queued before it', async ({ page }) => {
    let release;
    let held = new Promise(resolve => { release = resolve; });
    lookup = async () => { await held; return found({ fields: { name_ja: { value: '古い', source: 'Tabelog' } } }); };
    await page.goto(base + '/');
    await page.locator('tr.row', { hasText: 'Hakata Furyu' }).click();
    const sent = [];
    let releaseSave = () => {};
    let heldSave = Promise.resolve();
    await page.route('**/api/places/restaurants/*', async route => { sent.push(JSON.parse(route.request().postData())); await heldSave; await route.continue(); });
    const button = page.locator('tr.form').getByRole('button', { name: 'Autofill from the links' });
    const state = page.locator('tr.form .actions .state').first();

    // The link is being corrected, not yet left, when the answer about the old one comes
    await button.click();
    await expect(button).toBeDisabled();
    await page.locator('tr.form [data-key="tabelog_link"]').fill('https://tabelog.com/new/');
    release();
    await expect(state).toHaveText('the place changed meanwhile: try again');
    expect(sent).toHaveLength(0);
    await page.locator('tr.form [data-key="tabelog_link"]').fill('');

    // A save is in flight; the autofill waits for it, and the link is corrected behind it
    lookup = async () => found({ fields: { name_ja: { value: '古い', source: 'Tabelog' } } });
    heldSave = new Promise(resolve => { releaseSave = resolve; });
    await page.locator('tr.form [data-key="points"]').fill('Held.');
    await page.locator('tr.form [data-key="points"]').press('Tab');
    await button.click();
    await page.locator('tr.form [data-key="google_maps_link"]').fill('https://www.google.com/maps/place/1');
    await page.locator('tr.form [data-key="google_maps_link"]').press('Tab');
    releaseSave();
    await expect(page.locator('tr.form [data-key="google_maps_link"] + .state')).toHaveText('saved');
    await expect(state).toHaveText(/try again/);
    expect(sent.map((body) => Object.keys(body.fields ?? {}).join())).toEqual(['points', 'google_maps_link']);
    expect(seeder()).not.toContain('古い');

    // A field typed in while the autofill is being written keeps what was typed
    heldSave = new Promise(resolve => { releaseSave = resolve; });
    await button.click();
    await expect(state).toHaveText('saving…');
    await page.locator('tr.form [data-add]').selectOption('name_ja');
    await page.locator('tr.form [data-key="name_ja"]').fill('自分で');
    releaseSave();
    await expect(page.locator('tr.form .autofill')).toContainText('Filled: name_ja (Tabelog).');
    await expect(page.locator('tr.form [data-key="name_ja"]')).toHaveValue('自分で');
  });

  test('autofill is checked again when its edit is sent, and keeps a field typed and left meanwhile', async ({ page }) => {
    let release;
    const held = new Promise(resolve => { release = resolve; });
    lookup = async () => { await held; return found({ fields: { tabelog_link: { value: 'https://tabelog.com/found/', source: 'nobody' } } }); };
    await page.goto(base + '/');
    await page.locator('tr.row', { hasText: 'Hakata Furyu' }).click();
    const sent = [];
    let releaseSave;
    let heldSave = new Promise(resolve => { releaseSave = resolve; });
    await page.route('**/api/places/restaurants/*', async route => { sent.push(JSON.parse(route.request().postData())); await heldSave; await route.continue(); });
    const button = page.locator('tr.form').getByRole('button', { name: 'Autofill from the links' });
    const state = page.locator('tr.form .actions .state').first();
    const keys = () => sent.map((body) => Object.keys(body.fields ?? {}).join());

    // The links are being read; a save starts and stays in flight; the answer comes, is checked, and
    // the edit waits behind that save; the Maps link is corrected meanwhile
    await button.click();
    await expect(state).toHaveText('reading the links…');
    await page.locator('tr.form [data-key="points"]').fill('Held.');
    await page.locator('tr.form [data-key="points"]').press('Tab');
    await expect.poll(keys).toEqual(['points']);
    release();
    await expect(state).toHaveText('saving…');
    await page.locator('tr.form [data-key="google_maps_link"]').fill('https://www.google.com/maps/place/1');
    releaseSave();
    await expect(state).toHaveText('the place changed meanwhile: try again');
    expect(keys()).toEqual(['points']);
    expect(seeder()).not.toContain('tabelog.com/found');
    await page.locator('tr.form [data-key="google_maps_link"]').fill('https://www.google.com/maps/place/0');

    // The edit is being written; the field it fills is typed in and left: what was typed stays, and is saved after
    heldSave = new Promise(resolve => { releaseSave = resolve; });
    await button.click();
    await expect.poll(keys).toEqual(['points', 'tabelog_link']); // the autofill, in flight
    await page.locator('tr.form [data-key="tabelog_link"]').fill('https://tabelog.com/mine/');
    await page.locator('tr.form [data-key="tabelog_link"]').press('Tab');
    releaseSave();
    await expect(page.locator('tr.form [data-key="tabelog_link"] + .state')).toHaveText('saved');
    await expect(page.locator('tr.form [data-key="tabelog_link"]')).toHaveValue('https://tabelog.com/mine/');
    expect(keys()).toEqual(['points', 'tabelog_link', 'tabelog_link']);
    expect(seeder()).toContain("'tabelog_link' => 'https://tabelog.com/mine/',");
  });

  test('an autofill written just before the list is read again shows nothing of what the seeder no longer has', async ({ page }) => {
    lookup = async () => found({ tags: { list: ['ramen', 'japanese', 'e-money'], added: ['e-money'], removed: [] } });
    await page.goto(base + '/');
    await page.locator('tr.row', { hasText: 'Hakata Furyu' }).click();
    // The PATCH is written, and its answer held back
    let release;
    const held = new Promise(resolve => { release = resolve; });
    let written;
    const done = new Promise(resolve => { written = resolve; });
    await page.route('**/api/places/restaurants/*', async route => {
      const response = await route.fetch();
      written();
      await held;
      await route.fulfill({ response });
    });
    await page.locator('tr.form').getByRole('button', { name: 'Autofill from the links' }).click();
    await done;
    expect(seeder()).toContain("$resto->attachTags(['ramen', 'japanese', 'e-money']);");
    // Someone changes the tags in a text editor, and the page reads the list again
    writeFileSync(seederPath(), seeder().replace("['ramen', 'japanese', 'e-money']", "['ramen', 'japanese', 'tonkotsu']"));
    await page.getByRole('button', { name: 'Reload' }).click();
    await expect(page.locator('tr.form [data-tags]')).toHaveValue('ramen, japanese, tonkotsu');
    release();
    // The answer of the write arrives (the form was drawn again by the reload: no message to wait for)
    await page.evaluate(() => state.saving.restaurants.then(() => new Promise(resolve => setTimeout(resolve, 50))));
    await expect(page.locator('tr.form [data-tags]')).toHaveValue('ramen, japanese, tonkotsu');
    await expect(page.locator('tr.form .autofill')).toHaveText(''); // no "Filled: tags + e-money" for tags the seeder does not have
  });

  test('the list is filtered by visited or not', async ({ page }) => {
    await page.goto(base + '/');
    await expect(page.locator('#count')).toHaveText('22 of 22');
    const visited = (seeder().match(/'visited' => true/g) ?? []).length;
    expect(seeder()).not.toContain("'visited' => false");
    // The three karaokes of the fixture are not visited (it also stands in for the stores and the bars)
    await page.locator('#visited').selectOption('no');
    await expect(page.locator('#count')).toHaveText('9 of 22');
    await expect(page.locator('tr.row', { hasText: 'Hakata Furyu' })).toHaveCount(0);
    // A restaurant marked as not visited in its form joins them
    await page.locator('#visited').selectOption('');
    await page.locator('tr.row', { hasText: 'Hakata Furyu' }).click();
    await page.locator('tr.form [data-key="visited"]').uncheck();
    await expect(page.locator('tr.form [data-key="visited"] + .state')).toHaveText('saved');
    expect(seeder().match(/'visited' => true/g) ?? []).toHaveLength(visited - 1);
    await page.locator('#visited').selectOption('no');
    await expect(page.locator('#count')).toHaveText('10 of 22');
    await expect(page.locator('tr.row', { hasText: 'Hakata Furyu' })).toHaveCount(1);
    await page.locator('#visited').selectOption('yes');
    await expect(page.locator('#count')).toHaveText('12 of 22');
    await expect(page.locator('tr.row', { hasText: 'Hakata Furyu' })).toHaveCount(0);
  });

  test('autofill clicked while the corrected name is being saved works on the renamed place', async ({ page }) => {
    lookup = async () => found({ fields: { name_ja: { value: '博多風龍', source: 'Tabelog' } } });
    await page.goto(base + '/');
    await page.locator('tr.row', { hasText: 'Hakata Furyu' }).click();
    let release;
    const held = new Promise(resolve => { release = resolve; });
    await page.route('**/api/places/restaurants/*', async route => { await held; await route.continue(); });
    await page.locator('tr.form [data-key="name"]').fill('Hakata Fuuryuu');
    await page.locator('tr.form [data-key="name"]').press('Tab');
    await expect(page.locator('tr.form [data-key="name"] + .state')).toHaveText('saving…');
    // The button is clicked on the place as it was; the save of the name ends first, and the place is still the one of the form
    await page.locator('tr.form').getByRole('button', { name: 'Autofill from the links' }).click();
    release();
    await expect(page.locator('tr.form .autofill')).toContainText('Filled: name_ja (Tabelog).');
    expect(seeder()).toContain("'name' => 'Hakata Fuuryuu',\n            'name_ja' => '博多風龍',");
  });

  test('a message next to a field does not move the form, and a button clicked from that field gets the click', async ({ page }) => {
    lookup = async () => found({ fields: { name_ja: { value: '博多風龍', source: 'Tabelog' } } });
    await page.goto(base + '/');
    await page.locator('tr.row', { hasText: 'Hakata Furyu' }).click();
    const button = page.locator('tr.form').getByRole('button', { name: 'Autofill from the links' });
    // Where the button is in the page, whatever the scroll, and how wide the page is
    const place = () => page.evaluate(() => {
      const el = document.querySelector('tr.form [data-autofill]');
      return { top: Math.round(el.getBoundingClientRect().top + scrollY), width: document.documentElement.scrollWidth };
    });
    // Straight from the field to the button: the blur saves the field, the same click runs the autofill
    await page.locator('tr.form [data-key="location"]').fill('Shibuya, Dogenzaka');
    await button.click();
    await expect(page.locator('tr.form .autofill')).toContainText('Filled: name_ja (Tabelog).');
    await expect(page.locator('tr.form [data-key="location"] + .state')).toHaveText('saved');
    // A usual error message does not move the button either
    const before = await place();
    await page.locator('tr.form [data-key="score_lunch"]').fill('99999');
    await page.locator('tr.form [data-key="score_lunch"]').press('Tab');
    await expect(page.locator('tr.form [data-key="score_lunch"] + .state')).toContainText('must be a whole number');
    expect(await place()).toEqual(before);
    // Nor a long error of the server (php -l refusing the file): cut on its line, whole in its title,
    // the field still wide enough to read, the page no wider
    const long = `php -l failed on /somewhere/RestaurantsTableSeeder.php:\n${'PHP Parse error: syntax error, unexpected token. '.repeat(6)}\nNothing was written.`;
    await page.route('**/api/places/restaurants/*', route => route.fulfill({ status: 400, contentType: 'application/json', body: JSON.stringify({ error: long }) }));
    await page.locator('tr.form [data-key="type"]').fill('Noodles');
    await page.locator('tr.form [data-key="type"]').press('Tab');
    const message = page.locator('tr.form [data-key="type"] + .state');
    await expect(message).toHaveAttribute('title', long);
    expect(await place()).toEqual(before);
    expect((await page.locator('tr.form [data-key="type"]').boundingBox()).width).toBeGreaterThan(200);
  });
});

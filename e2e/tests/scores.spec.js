// What the scores mean: a tile of the details opens its scale, the "?" of the list opens the legend (doc/21-score-scales.md)
const { test, expect } = require('@playwright/test');
const { showResults } = require('./helpers');

test.describe('Score scales', () => {
  test('a score tile of the details opens its scale under the row, one at a time', async ({ page }) => {
    await page.goto('/restaurants');
    await showResults(page);
    await page.locator('#results a.resultCell').first().click();
    const lunch = page.locator('#mainDetails [data-scale="lunch"]');
    const food = page.locator('#mainDetails [data-scale="food"]');
    await expect(page.locator('#scale-lunch')).toBeHidden();

    await lunch.click();
    await expect(lunch).toHaveAttribute('aria-expanded', 'true');
    await expect(page.locator('#scale-lunch')).toBeVisible();
    // The value of the place is the one marked in the scale
    const grade = (await lunch.locator('.grade').textContent()).trim().split('/')[0];
    await expect(page.locator('#scale-lunch li[aria-current="true"] .scaleValue')).toHaveText(grade);
    await expect(page.locator('#scale-lunch li')).toHaveCount(5);

    // Another tile: its scale takes the place of the first
    await food.click();
    await expect(page.locator('#scale-food')).toBeVisible();
    await expect(page.locator('#scale-lunch')).toBeHidden();
    await expect(lunch).toHaveAttribute('aria-expanded', 'false');

    // The same tile again closes it; the keyboard opens it like a click (it is a button)
    await food.click();
    await expect(page.locator('#scale-food')).toBeHidden();
    await food.focus();
    await page.keyboard.press('Enter');
    await expect(page.locator('#scale-food')).toBeVisible();

    // The price of the lunch says what it is
    await page.locator('#mainDetails [data-scale="cost"]').click();
    await expect(page.locator('#scale-cost')).toHaveText('Estimated price for a lunch');
  });

  test('the scales work on the standalone page of a place, in Japanese too', async ({ page }) => {
    await page.goto('/ja/restaurants');
    await showResults(page);
    const href = await page.locator('#results a.resultCell').first().getAttribute('href');
    await page.goto(href);
    await page.locator('[data-scale="lunch"]').click();
    await expect(page.locator('#scale-lunch')).toBeVisible();
    await expect(page.locator('#scale-lunch')).toContainText('ランチの総合評価');
    await expect(page.locator('#scale-lunch')).toContainText('微妙');
  });

  test('the "?" of the list opens the legend of its columns, closed by its button, Escape or a click outside', async ({ page }) => {
    await page.goto('/restaurants');
    await showResults(page);
    const legend = page.locator('#scoreLegend');
    await expect(legend).toBeHidden();
    await page.locator('#scoreLegendButton').click();
    await expect(legend).toBeVisible();
    await expect(legend.locator('#legend-lunch')).toContainText('1 meh...');
    await expect(legend.locator('.scalePanel')).toHaveCount(7); // dst., cost and the five scores
    // The whole legend fits in the window, or scrolls inside it
    const box = await legend.boundingBox();
    const viewport = page.viewportSize();
    expect(box.y).toBeGreaterThanOrEqual(0);
    expect(box.y + box.height).toBeLessThanOrEqual(viewport.height + 1);
    expect(box.width).toBeLessThanOrEqual(viewport.width + 1);

    await legend.locator('.legendClose').click();
    await expect(legend).toBeHidden();

    await page.locator('#scoreLegendButton').click();
    await expect(legend).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(legend).toBeHidden();

    // A click on the dimmed page around it, and not one on the border of the legend
    await page.locator('#scoreLegendButton').click();
    await expect(legend).toBeVisible();
    const edge = await legend.boundingBox();
    await page.mouse.click(edge.x + edge.width / 2, edge.y + 1);
    await expect(legend).toBeVisible();
    await page.mouse.click(5, 5);
    await expect(legend).toBeHidden();
    // The list was not touched by any of it
    await expect(page.locator('#results .resultsCount')).toBeVisible();
  });
});

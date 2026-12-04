import { test, expect } from '../fixtures/pages';

/**
 * Sheet "06 Bestsellers Page" — DESKTOP.
 *
 * The Bestsellers page is a standard collection page whose generic PLP
 * behaviours — page load, controls, card → PDP navigation and add-to-cart — are
 * already covered once in "05 Shop All Products" (the representative PLP) and
 * are NOT duplicated here. Only the case that is genuinely specific to the
 * Bestsellers collection is kept: that the grid is actually filtered/merchandised
 * to bestsellers rather than showing the raw catalogue.
 */
test.describe('06 Bestsellers — Smoke', () => {
  test.describe.configure({ timeout: 120_000 });

  test('BV_BEST_POS_003 — the collection is genuinely filtered to bestsellers', { tag: '@smoke' }, async ({
    collectionPage,
    page,
  }) => {
    await collectionPage.openByHandle('bestsellers');
    await expect
      .poll(() => collectionPage.productCardCount(), { timeout: 15_000 })
      .toBeGreaterThan(0);
    const total = await collectionPage.productCardCount();

    // Every card carries a badge/ribbon (the collection is tagged, not the raw
    // catalogue).
    const badged = await page.locator('#product-grid .card-wrapper:has(.card__badge)').count();
    expect(badged).toBe(total);

    // A strong majority explicitly carry the "Bestseller" ribbon text. (A few
    // badges are image-based or other promo types, so this asserts the majority
    // rather than every single card.)
    const bestsellerTagged = await page
      .locator('#product-grid .card-wrapper', { hasText: /best ?seller/i })
      .count();
    expect(bestsellerTagged).toBeGreaterThanOrEqual(Math.ceil(total * 0.6));
  });
});

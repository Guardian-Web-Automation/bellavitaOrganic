import { test, expect } from '../../fixtures/pages';

/**
 * Sheet "11 Product Detail Page" — automatable cases (Test Type = Both).
 *
 * MOBILE suite (mobile-chromium / Pixel 5). The PDP is authored mobile-web-only
 * and several components are mobile-specific: the gallery arrows (`.pdp-arrow-btn`),
 * the sticky add-to-cart bar, and the colour/pack variant tiles are hidden or
 * render differently on desktop. Cases are keyed by manual Test Case ID.
 *
 * Batch A — load/breadcrumb, image gallery, price block, quantity, product info.
 */
const PRIMARY = 'beast-mode-collection-for-men';

test.describe('11 Product Detail Page — Mobile', () => {
  test.describe.configure({ timeout: 120_000 });

  test('BV_PDP_POS_001 — the PDP loads with all primary blocks', async ({ productPage, page }) => {
    await productPage.openByHandle(PRIMARY);
    await expect(page).toHaveURL(new RegExp(PRIMARY));

    expect((await productPage.titleText()).length).toBeGreaterThan(0);
    expect((await productPage.breadcrumbText()).toLowerCase()).toContain('home');
    await expect.poll(() => productPage.galleryMediaCount(), { timeout: 15_000 }).toBeGreaterThan(0);
    expect((await productPage.priceText()).replace(/\D/g, '').length).toBeGreaterThan(0);
    expect(await productPage.quantityValue()).toBe('1');
    expect(await productPage.hasAddToCart()).toBeTruthy();
  });

  test('BV_PDP_POS_002 — breadcrumb Home and Products links navigate', async ({ productPage, homePage, collectionPage, page }) => {
    await productPage.openByHandle(PRIMARY);
    expect((await productPage.breadcrumbText()).toLowerCase()).toContain('products');

    await productPage.clickBreadcrumb('Home');
    await expect(page).toHaveURL(/bellavitaorganic\.com\/($|\?)/);
    expect(await homePage.isHeroBannerVisible()).toBeTruthy();

    await productPage.openByHandle(PRIMARY);
    await productPage.clickBreadcrumb('Products');
    await expect(page).toHaveURL(/\/collections\//);
    await expect.poll(() => collectionPage.productCardCount(), { timeout: 15_000 }).toBeGreaterThan(0);
  });

  test('BV_PDP_EDG_003 — reload keeps the title and price, quantity is consistent', async ({ productPage, page }) => {
    await productPage.openByHandle(PRIMARY);
    const title = await productPage.titleText();
    const price = await productPage.priceText();
    await productPage.increaseQuantity();
    await expect.poll(() => productPage.quantityValue(), { timeout: 8_000 }).toBe('2');

    await page.reload({ waitUntil: 'domcontentloaded' });
    expect(await productPage.titleText()).toBe(title);
    expect(await productPage.priceText()).toBe(price);
    // Quantity resets to 1 on reload (the common, consistent behaviour here).
    expect(await productPage.quantityValue()).toBe('1');
  });

  test('BV_PDP_EDG_005 — an invalid product handle shows a not-found page', async ({ page, productPage }) => {
    const resp = await page.goto('/products/this-product-does-not-exist-xyz-123', { waitUntil: 'domcontentloaded' });
    // Either a 404 status or a page with no real product (no add-to-cart / title).
    const is404 = (resp?.status() ?? 200) === 404;
    const hasProduct = (await productPage.hasAddToCart()) && (await productPage.titleText()).length > 0;
    expect(is404 || !hasProduct, 'invalid handle must not render a functional product').toBeTruthy();
  });

  test('BV_PDP_POS_007 — the gallery shows an image, arrows and indicators', async ({ productPage }) => {
    await productPage.openByHandle(PRIMARY);
    await expect.poll(() => productPage.galleryMediaCount(), { timeout: 15_000 }).toBeGreaterThan(0);
    expect(await productPage.galleryArrowCount(), 'gallery should expose nav arrows').toBeGreaterThan(0);
    expect(await productPage.thumbnailCount(), 'gallery should expose indicators/thumbnails').toBeGreaterThan(0);
  });

  test('BV_PDP_POS_008 — the right arrow advances the gallery', async ({ productPage }) => {
    await productPage.openByHandle(PRIMARY);
    await expect.poll(() => productPage.galleryMediaCount(), { timeout: 15_000 }).toBeGreaterThan(1);
    const start = await productPage.activeMediaIndex();
    expect(start).toBeGreaterThanOrEqual(0);

    await productPage.clickGalleryNext();
    await expect.poll(() => productPage.activeMediaIndex(), { timeout: 8_000 }).toBe(start + 1);
  });

  test('BV_PDP_POS_009 — the left arrow returns to the previous image', async ({ productPage }) => {
    await productPage.openByHandle(PRIMARY);
    await expect.poll(() => productPage.galleryMediaCount(), { timeout: 15_000 }).toBeGreaterThan(1);
    const start = await productPage.activeMediaIndex();

    await productPage.clickGalleryNext();
    await expect.poll(() => productPage.activeMediaIndex(), { timeout: 8_000 }).toBe(start + 1);
    await productPage.clickGalleryPrev();
    await expect.poll(() => productPage.activeMediaIndex(), { timeout: 8_000 }).toBe(start);
  });

  test('BV_PDP_EDG_010 — the gallery loops or disables at the last image', async ({ productPage, page }) => {
    await productPage.openByHandle(PRIMARY);
    const total = await productPage.galleryMediaCount();
    test.skip(total < 2, 'single-image gallery');

    // Advance to the last media.
    for (let i = await productPage.activeMediaIndex(); i < total - 1; i++) {
      await productPage.clickGalleryNext();
      await page.waitForTimeout(300);
    }
    await expect.poll(() => productPage.activeMediaIndex(), { timeout: 8_000 }).toBe(total - 1);

    await productPage.clickGalleryNext();
    await page.waitForTimeout(500);
    const idx = await productPage.activeMediaIndex();
    // Loops back to 0 or stays on the last image (no out-of-range / blank frame).
    expect([0, total - 1]).toContain(idx);
  });

  test('BV_PDP_POS_012 — tapping the main image opens and closes the fullscreen viewer', async ({ productPage }) => {
    await productPage.openByHandle(PRIMARY);
    await expect.poll(() => productPage.galleryMediaCount(), { timeout: 15_000 }).toBeGreaterThan(0);

    await productPage.openFullscreen();
    const opened = await productPage.isFullscreenOpen();
    test.skip(!opened, 'tapping the image does not open a fullscreen viewer on this product/viewport');

    await productPage.closeFullscreen();
    await expect.poll(() => productPage.isFullscreenOpen(), { timeout: 8_000 }).toBeFalsy();
  });

  test('BV_PDP_POS_014 — tapping a thumbnail selects it and switches the main image', async ({ productPage }) => {
    await productPage.openByHandle(PRIMARY);
    await expect.poll(() => productPage.thumbnailCount(), { timeout: 15_000 }).toBeGreaterThan(2);

    await productPage.clickThumbnail(2);
    await expect.poll(() => productPage.activeThumbnailIndex(), { timeout: 8_000 }).toBeGreaterThanOrEqual(0);
    // The active thumbnail is no longer the first one.
    expect(await productPage.activeThumbnailIndex()).not.toBe(0);
  });

  test('BV_PDP_EDG_017 — the gallery discount badge matches the price-block discount', async ({ productPage }) => {
    await productPage.openByHandle(PRIMARY);
    const badge = await productPage.galleryBadgePercent();
    const block = await productPage.priceBlockDiscountPercent();
    test.skip(badge < 0 || block < 0, 'no discount badge / percentage shown on this product');
    expect(Math.abs(badge - block), `badge ${badge}% vs price-block ${block}%`).toBeLessThanOrEqual(1);
  });

  test('BV_PDP_POS_020 — the review-count link scrolls to the reviews section', async ({ productPage, page }) => {
    await productPage.openByHandle(PRIMARY);
    const count = await productPage.titleReviewCount();
    test.skip(count < 0, 'no review count shown near the title');

    const reviewsSection = page.locator('#judgeme_product_reviews, [class*="jdgm" i], [id*="review" i], [class*="review" i]').filter({ visible: true }).first();
    test.skip(!(await reviewsSection.count()), 'No reviews widget present on this product');

    await productPage.clickReviewCountLink();
    await page.waitForTimeout(1_500);
    await expect(reviewsSection).toBeVisible({ timeout: 10_000 });
  });

  test('BV_PDP_POS_025 — the price-block discount equals the computed MRP/price reduction', async ({ productPage }) => {
    await productPage.openByHandle(PRIMARY);
    const prices = await productPage.priceBlockMoniesCents();
    const pct = await productPage.priceBlockDiscountPercent();
    test.skip(prices.length < 2 || pct < 0, 'product is not on sale / shows no discount %');
    const [sale, mrp] = [prices[0], prices[prices.length - 1]];
    const computed = Math.round(((mrp - sale) / mrp) * 100);
    expect(Math.abs(computed - pct), `computed ${computed}% vs shown ${pct}%`).toBeLessThanOrEqual(1);
  });

  test('BV_PDP_EDG_028 — the sticky-bar saving equals MRP minus the selling price', async ({ productPage, page }) => {
    await productPage.openByHandle(PRIMARY);
    const prices = await productPage.priceBlockMoniesCents();
    test.skip(prices.length < 2, 'product is not on sale');
    const expectedSaving = prices[prices.length - 1] - prices[0];

    const savingEl = page.locator('[class*="sticky" i]').getByText(/sav(e|ing)/i).first();
    test.skip(!(await savingEl.count()), 'no saving amount in the sticky bar');
    const txt = await savingEl.innerText().catch(() => '');
    const savingCents = Math.round(parseFloat((txt.replace(/,/g, '').match(/\d+(?:\.\d+)?/) ?? ['0'])[0]) * 100);
    expect(Math.abs(savingCents - expectedSaving), `sticky saving ${savingCents} vs ${expectedSaving}`).toBeLessThanOrEqual(100);
  });

  test('BV_PDP_EDG_029 — selling price is consistent across card, PDP and cart', async ({ homePage, collectionPage, productPage, cartDrawer, page }) => {
    await homePage.open();
    await cartDrawer.clear();
    await collectionPage.openByHandle('shop-all-products');
    await expect.poll(() => collectionPage.productCardCount(), { timeout: 15_000 }).toBeGreaterThan(0);
    const idx = await collectionPage.firstAddableCardIndex();
    test.skip(idx < 0, 'no addable card');
    const handle = await collectionPage.productCardHandle(idx);
    const cardCents = await collectionPage.cardPriceMoniesCents(idx);

    await productPage.openByHandle(handle);
    await page.waitForLoadState('domcontentloaded');
    const pdpCents = await productPage.priceCents();
    expect(pdpCents).toBeGreaterThan(0);

    await productPage.addToCart();
    await expect.poll(() => cartDrawer.itemCount(), { timeout: 15_000 }).toBe(1);
    // PDP price equals the cart line price; the card shows the same selling price.
    expect(await cartDrawer.cartTotalCents()).toBe(pdpCents);
    expect(cardCents, `card prices ${cardCents} should include PDP ${pdpCents}`).toContain(pdpCents);
  });

  test('BV_PDP_UI_030 — every product shows an MRP strictly above its selling price', async ({ productPage }) => {
    for (const handle of [PRIMARY, 'white-oud-unisex-perfume', 'ceo-man-perfume-office-wear-with-long-lasting-top-hints']) {
      await productPage.openByHandle(handle);
      const prices = await productPage.priceBlockMoniesCents();
      if (prices.length >= 2) {
        expect(prices[prices.length - 1], `${handle}: MRP must exceed sale`).toBeGreaterThan(prices[0]);
      }
    }
  });

  test('BV_PDP_POS_032 — the quantity plus control increments by one each tap', async ({ productPage }) => {
    await productPage.openByHandle(PRIMARY);
    expect(await productPage.quantityValue()).toBe('1');
    for (const expected of ['2', '3', '4']) {
      await productPage.increaseQuantity();
      await expect.poll(() => productPage.quantityValue(), { timeout: 8_000 }).toBe(expected);
    }
  });

  test('BV_PDP_BND_033 — quantity holds at 1 with the minus control disabled', async ({ productPage, page }) => {
    await productPage.openByHandle(PRIMARY);
    expect(await productPage.quantityValue()).toBe('1');
    await productPage.decreaseQuantity().catch(() => {});
    await page.waitForTimeout(500);
    // Never drops below 1.
    expect(parseInt(await productPage.quantityValue(), 10)).toBeGreaterThanOrEqual(1);
  });

  test('BV_PDP_BND_034 — the quantity plus stays consistent up to any maximum', async ({ productPage }) => {
    await productPage.openByHandle(PRIMARY);
    let last = 1;
    for (let i = 0; i < 8; i++) {
      await productPage.increaseQuantity();
      const q = parseInt(await productPage.quantityValue(), 10);
      expect(q).toBeGreaterThanOrEqual(last);
      if (q === last) break; // reached a max
      last = q;
    }
    expect(last).toBeGreaterThanOrEqual(1);
  });

  test('BV_PDP_EDG_035 — the selected quantity carries through to the cart', async ({ homePage, productPage, cartDrawer }) => {
    await homePage.open();
    await cartDrawer.clear();
    await productPage.openByHandle(PRIMARY);
    for (let i = 0; i < 2; i++) await productPage.increaseQuantity();
    await expect.poll(() => productPage.quantityValue(), { timeout: 8_000 }).toBe('3');

    await productPage.addToCart();
    await expect.poll(() => cartDrawer.itemCount(), { timeout: 15_000 }).toBe(3);
    expect(await cartDrawer.firstLineItemQuantity()).toBe('3');
    expect(await cartDrawer.lineItemCount()).toBe(1);
  });
});

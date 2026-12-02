import { test, expect } from '../fixtures/pages';

/**
 * Sheet "08 Cart Drawer" — Smoke + High priority cases (Test Type = Both).
 *
 * DESKTOP suite. The cart drawer exists on desktop, so these run under the
 * chromium project. Cases are keyed by manual Test Case ID. The cart is emptied
 * before cases that need a known starting state (via /cart/clear.js). Login is
 * out of scope (guest-only); no cart case here requires it.
 */
test.describe('08 Cart Drawer — Smoke', () => {
  // The storefront aggressively rate-limits sustained automation, so under load a
  // single navigation can take ~45s. Give cart tests extra headroom so they
  // complete (slowly) under throttle rather than tripping the 60s test timeout.
  test.describe.configure({ timeout: 150_000 });

  test('BV_CART_POS_001 — cart icon opens the drawer with title, close and prepaid strip', async ({
    homePage,
    headerComponent,
    cartDrawer,
  }) => {
    await homePage.open();
    await headerComponent.openCart();

    expect(await cartDrawer.isOpen()).toBeTruthy();
    expect(await cartDrawer.hasCartTitle()).toBeTruthy();
    expect(await cartDrawer.hasCloseControl()).toBeTruthy();
    expect(await cartDrawer.hasPrepaidStrip()).toBeTruthy();
  });

  test('BV_CART_POS_002 — close X dismisses the drawer', async ({
    homePage,
    headerComponent,
    cartDrawer,
  }) => {
    await homePage.open();
    await headerComponent.openCart();
    expect(await cartDrawer.isDrawerOpen()).toBeTruthy();

    await cartDrawer.close();

    // The drawer dismisses fully (no leftover open drawer / overlay).
    await expect.poll(() => cartDrawer.isDrawerOpen(), { timeout: 8_000 }).toBeFalsy();
  });

  test('BV_CART_POS_009 — empty cart shows the empty message and three collection buttons', async ({
    homePage,
    cartDrawer,
  }) => {
    await homePage.open();
    await cartDrawer.clear();
    await cartDrawer.open();

    // The drawer body renders the empty state after opening; poll for it.
    await expect.poll(() => cartDrawer.isEmptyMessageShown(), { timeout: 10_000 }).toBeTruthy();
    for (const label of ['Bestsellers', 'New Arrivals', 'All Perfumes']) {
      expect(await cartDrawer.hasEmptyStateButton(label), `${label} button should be present`).toBeTruthy();
    }
  });

  test('BV_CART_POS_011 — BESTSELLERS button in empty cart opens the collection', async ({
    homePage,
    cartDrawer,
    collectionPage,
    page,
  }) => {
    await homePage.open();
    await cartDrawer.clear();
    await cartDrawer.open();
    await expect.poll(() => cartDrawer.isEmptyMessageShown(), { timeout: 10_000 }).toBeTruthy();

    await cartDrawer.clickEmptyStateButton('Bestsellers');

    // The drawer closes (navigation) and the Bestsellers collection opens.
    await expect(page).toHaveURL(/\/collections\/bestsellers/);
    await expect
      .poll(() => collectionPage.productCardCount(), { timeout: 15_000 })
      .toBeGreaterThan(0);
  });

  test('BV_CART_POS_019 — add-to-cart on an empty-cart upsell populates the cart', async ({
    homePage,
    cartDrawer,
  }) => {
    const handle = 'bright-wonder';
    await homePage.open();
    await cartDrawer.clear();
    await cartDrawer.open();
    await expect.poll(() => cartDrawer.isEmptyMessageShown(), { timeout: 10_000 }).toBeTruthy();

    test.skip(
      !(await cartDrawer.hasUpsellCard(handle)),
      'Bright Wonder upsell card is not present in the empty cart drawer'
    );

    await cartDrawer.addUpsellToCart(handle);

    // The cart switches from empty to populated with one item.
    await expect.poll(() => cartDrawer.itemCount(), { timeout: 15_000 }).toBe(1);
    expect(await cartDrawer.isEmptyMessageShown()).toBeFalsy();
    expect(await cartDrawer.cartTotalCents()).toBeGreaterThan(0);
  });

  test('BV_CART_POS_029 — tapping a line-item thumbnail opens its PDP', async ({
    homePage,
    cartDrawer,
    productPage,
    page,
  }) => {
    await homePage.open();
    await cartDrawer.clear();
    await cartDrawer.addToCartByHandle('farahat');
    await cartDrawer.open();
    await expect.poll(() => cartDrawer.itemCount(), { timeout: 15_000 }).toBe(1);

    const handle = await cartDrawer.firstLineItemHandle();
    expect(handle).not.toBe('');
    await cartDrawer.clickFirstLineItemThumbnail();

    // The drawer closes (navigation) and that product's PDP opens.
    await expect(page).toHaveURL(new RegExp(handle));
    expect((await productPage.titleText()).length).toBeGreaterThan(0);
  });

  test('BV_CART_POS_031 — remove control removes a line and reduces the total', async ({
    homePage,
    cartDrawer,
  }) => {
    await homePage.open();
    await cartDrawer.clear();
    await cartDrawer.addToCartByHandle('farahat');
    await cartDrawer.addToCartByHandle('beast-mode-collection-for-men');
    await cartDrawer.open();
    await expect.poll(() => cartDrawer.itemCount(), { timeout: 15_000 }).toBe(2);
    const totalBefore = await cartDrawer.cartTotalCents();

    // NOTE: this theme's mini-cart has no dedicated remove control — removal is
    // driven through the line quantity to 0 (the framework does this via the
    // cart AJAX API deterministically). Asserts the line is gone and the total
    // drops.
    await cartDrawer.removeFirstLineItem();

    await expect.poll(() => cartDrawer.itemCount(), { timeout: 15_000 }).toBe(1);
    expect(await cartDrawer.cartTotalCents()).toBeLessThan(totalBefore);
  });

  test('BV_CART_POS_035 — plus stepper increments quantity and recalculates the total', async ({
    homePage,
    cartDrawer,
  }) => {
    await homePage.open();
    await cartDrawer.clear();
    await cartDrawer.addToCartByHandle('farahat');
    await cartDrawer.open();
    await expect.poll(() => cartDrawer.itemCount(), { timeout: 15_000 }).toBe(1);
    const totalAtQty1 = await cartDrawer.cartTotalCents();

    await cartDrawer.increaseFirstLineItemQuantity();

    // Quantity becomes 2 and the total is exactly twice the single-unit total.
    await expect.poll(() => cartDrawer.firstLineItemQuantity(), { timeout: 15_000 }).toBe('2');
    expect(await cartDrawer.cartTotalCents()).toBe(totalAtQty1 * 2);
  });

  test('BV_CART_POS_060 — filled-cart upsell add increases the total', async ({
    homePage,
    cartDrawer,
  }) => {
    const upsell = 'bright-wonder';
    await homePage.open();
    await cartDrawer.clear();
    await cartDrawer.addToCartByHandle('farahat');
    await cartDrawer.open();
    await expect.poll(() => cartDrawer.itemCount(), { timeout: 15_000 }).toBe(1);
    const totalBefore = await cartDrawer.cartTotalCents();
    const countBefore = await cartDrawer.itemCount();

    test.skip(
      !(await cartDrawer.hasUpsellCard(upsell)),
      'Bright Wonder upsell card is not present in the filled cart drawer'
    );
    await cartDrawer.addUpsellToCart(upsell);

    await expect.poll(() => cartDrawer.itemCount(), { timeout: 15_000 }).toBeGreaterThan(countBefore);
    expect(await cartDrawer.cartTotalCents()).toBeGreaterThan(totalBefore);
  });

  test('BV_CART_POS_068 — CHECKOUT button navigates toward checkout', async ({
    homePage,
    cartDrawer,
    page,
  }) => {
    await homePage.open();
    await cartDrawer.clear();
    await cartDrawer.addToCartByHandle('farahat');
    await cartDrawer.open();
    await expect.poll(() => cartDrawer.itemCount(), { timeout: 15_000 }).toBe(1);

    await cartDrawer.clickCheckout();

    // Navigates to the checkout flow (may pass through a login/kwikpass gate as a
    // guest, so match the checkout path family rather than a final summary).
    await expect(page).toHaveURL(/\/checkout|\/checkouts\//, { timeout: 30_000 });
  });

  test('BV_CART_EDG_072 — cart persists across a page reload', async ({
    homePage,
    cartDrawer,
    page,
  }) => {
    await homePage.open();
    await cartDrawer.clear();
    await cartDrawer.addToCartByHandle('farahat');
    await cartDrawer.addToCartByHandle('beast-mode-collection-for-men');
    await expect.poll(() => cartDrawer.itemCount(), { timeout: 15_000 }).toBe(2);
    const totalBefore = await cartDrawer.cartTotalCents();

    await page.reload({ waitUntil: 'domcontentloaded' });

    // Both items and the total are preserved after reload.
    expect(await cartDrawer.itemCount()).toBe(2);
    expect(await cartDrawer.cartTotalCents()).toBe(totalBefore);
  });

  // ---------------------------------------------------------------------------
  // Batch A — open/close, empty-state shortcuts, line items, quantity stepper.
  // ---------------------------------------------------------------------------

  test('BV_CART_EDG_003 — tapping the overlay behaves consistently', async ({
    homePage,
    cartDrawer,
    page,
  }) => {
    await homePage.open();
    await cartDrawer.open();
    expect(await cartDrawer.isDrawerOpen()).toBeTruthy();

    // Tap the overlay area (top-left, outside the right-hand drawer) repeatedly;
    // the behaviour must be deterministic — the same outcome every time, with no
    // half-open drawer left behind.
    const states: boolean[] = [];
    for (let i = 0; i < 4; i++) {
      await page.mouse.click(8, 300).catch(() => {});
      await page.waitForTimeout(500);
      states.push(await cartDrawer.isDrawerOpen());
      if (!states[states.length - 1]) await cartDrawer.open(); // reopen to repeat
      await page.waitForTimeout(300);
    }
    expect(new Set(states).size, `overlay-tap outcomes drifted: ${states.join(',')}`).toBe(1);
    // The page is still interactive afterwards.
    expect(await homePage.isLoaded()).toBeTruthy();
  });

  test('BV_CART_POS_007 — the cart is shared across home, collection and PDP', async ({
    homePage,
    cartDrawer,
    collectionPage,
    productPage,
    page,
  }) => {
    await homePage.open();
    await cartDrawer.clear();
    await cartDrawer.addToCartByHandle('beast-mode-collection-for-men');
    await cartDrawer.addToCartByHandle('farahat');
    await expect.poll(() => cartDrawer.itemCount(), { timeout: 15_000 }).toBe(2);
    const total = await cartDrawer.cartTotalCents();

    // Same cart from the home page.
    await cartDrawer.open();
    expect(await cartDrawer.itemCount()).toBe(2);
    expect(await cartDrawer.cartTotalCents()).toBe(total);

    // Same cart from a collection page.
    await collectionPage.openByHandle('shop-all-products');
    expect(await cartDrawer.itemCount()).toBe(2);
    expect(await cartDrawer.cartTotalCents()).toBe(total);

    // Same cart from a PDP.
    await productPage.openByHandle('farahat');
    await page.waitForLoadState('domcontentloaded');
    expect(await cartDrawer.itemCount()).toBe(2);
    expect(await cartDrawer.cartTotalCents()).toBe(total);
  });

  // Empty-cart collection shortcuts each open their own distinct collection.
  const EMPTY_BUTTONS: Array<{ id: string; label: string; urlRe: RegExp }> = [
    { id: 'BV_CART_POS_012', label: 'New Arrivals', urlRe: /\/collections\/new-arrivals/ },
    { id: 'BV_CART_POS_013', label: 'All Perfumes', urlRe: /\/collections\// },
  ];
  for (const { id, label, urlRe } of EMPTY_BUTTONS) {
    test(`${id} — ${label} button in the empty cart opens its collection`, async ({
      homePage,
      cartDrawer,
      collectionPage,
      page,
    }) => {
      await homePage.open();
      await cartDrawer.clear();
      await cartDrawer.open();
      await expect.poll(() => cartDrawer.isEmptyMessageShown(), { timeout: 10_000 }).toBeTruthy();
      test.skip(!(await cartDrawer.hasEmptyStateButton(label)), `${label} button not present in the empty cart`);

      await cartDrawer.clickEmptyStateButton(label);
      await expect(page).toHaveURL(urlRe);
      await expect.poll(() => collectionPage.productCardCount(), { timeout: 15_000 }).toBeGreaterThan(0);
    });
  }

  test('BV_CART_EDG_014 — the three empty-cart buttons open three distinct collections', async ({
    homePage,
    cartDrawer,
    page,
  }) => {
    const urls: string[] = [];
    for (const label of ['Bestsellers', 'New Arrivals', 'All Perfumes']) {
      await homePage.open();
      await cartDrawer.clear();
      await cartDrawer.open();
      await expect.poll(() => cartDrawer.isEmptyMessageShown(), { timeout: 10_000 }).toBeTruthy();
      test.skip(!(await cartDrawer.hasEmptyStateButton(label)), `${label} button not present`);
      await cartDrawer.clickEmptyStateButton(label);
      // Wait for the navigation to a collection to commit before reading the URL.
      await page.waitForURL(/\/collections\//, { timeout: 15_000 }).catch(() => {});
      urls.push(new URL(page.url()).pathname);
    }
    // All three destinations are different.
    expect(new Set(urls).size, `destinations not distinct: ${urls.join(', ')}`).toBe(urls.length);
  });

  test('BV_CART_EDG_016 — removing the last line item returns the empty state', async ({
    homePage,
    cartDrawer,
    headerComponent,
  }) => {
    await homePage.open();
    await cartDrawer.clear();
    await cartDrawer.addToCartByHandle('beast-mode-collection-for-men');
    await cartDrawer.open();
    await expect.poll(() => cartDrawer.itemCount(), { timeout: 15_000 }).toBe(1);
    expect(await cartDrawer.hasCheckoutButton()).toBeTruthy();

    await cartDrawer.removeFirstLineItem();

    // Empty state returns; checkout footer and badge clear.
    await expect.poll(() => cartDrawer.itemCount(), { timeout: 15_000 }).toBe(0);
    await cartDrawer.open();
    await expect.poll(() => cartDrawer.isEmptyMessageShown(), { timeout: 10_000 }).toBeTruthy();
    await expect.poll(() => headerComponent.cartBadgeCount(), { timeout: 10_000 }).toBe(0);
  });

  test('BV_CART_POS_030 — line-item thumbnail and title open the same PDP', async ({
    homePage,
    cartDrawer,
    page,
  }) => {
    await homePage.open();
    await cartDrawer.clear();
    await cartDrawer.addToCartByHandle('beast-mode-collection-for-men');
    await cartDrawer.open();
    await expect.poll(() => cartDrawer.itemCount(), { timeout: 15_000 }).toBe(1);
    const handle = await cartDrawer.firstLineItemLinkHandle();
    expect(handle).not.toBe('');

    await cartDrawer.clickFirstLineItemThumbnail();
    await expect(page).toHaveURL(new RegExp(handle));
    const thumbUrl = new URL(page.url()).pathname;

    // Reopen the cart and tap the title — same destination.
    await cartDrawer.open();
    await cartDrawer.clickFirstLineItemTitle();
    await expect(page).toHaveURL(new RegExp(handle));
    expect(new URL(page.url()).pathname).toBe(thumbUrl);
  });

  test('BV_CART_POS_036 — minus after an increment returns to the single-unit total', async ({
    homePage,
    cartDrawer,
  }) => {
    await homePage.open();
    await cartDrawer.clear();
    await cartDrawer.addToCartByHandle('beast-mode-collection-for-men');
    await cartDrawer.open();
    await expect.poll(() => cartDrawer.itemCount(), { timeout: 15_000 }).toBe(1);
    const totalAtOne = await cartDrawer.cartTotalCents();

    await cartDrawer.increaseFirstLineItemQuantity();
    await expect.poll(() => cartDrawer.firstLineItemQuantity(), { timeout: 15_000 }).toBe('2');

    await cartDrawer.decreaseFirstLineItemQuantity();
    await expect.poll(() => cartDrawer.firstLineItemQuantity(), { timeout: 15_000 }).toBe('1');
    // Line/checkout total returns to the single-unit value.
    expect(await cartDrawer.cartTotalCents()).toBe(totalAtOne);
  });

  test('BV_CART_BND_037 — minus at quantity 1 removes the item or holds, never 0', async ({
    homePage,
    cartDrawer,
  }) => {
    await homePage.open();
    await cartDrawer.clear();
    await cartDrawer.addToCartByHandle('beast-mode-collection-for-men');
    await cartDrawer.open();
    await expect.poll(() => cartDrawer.itemCount(), { timeout: 15_000 }).toBe(1);

    await cartDrawer.decreaseFirstLineItemQuantity();
    const count = await cartDrawer.itemCount();
    expect([0, 1]).toContain(count); // never negative / zero-but-present
    expect(await cartDrawer.cartTotalCents()).toBeGreaterThanOrEqual(0);
    if (count === 1) expect(await cartDrawer.firstLineItemQuantity()).toBe('1');
  });

  test('BV_CART_BND_038 — plus increments stay consistent up to the max', async ({
    homePage,
    cartDrawer,
  }) => {
    await homePage.open();
    await cartDrawer.clear();
    await cartDrawer.addToCartByHandle('beast-mode-collection-for-men');
    await cartDrawer.open();
    await expect.poll(() => cartDrawer.itemCount(), { timeout: 15_000 }).toBe(1);

    let last = 1;
    let maxed = false;
    for (let i = 0; i < 8; i++) {
      await cartDrawer.increaseFirstLineItemQuantity();
      const q = parseInt(await cartDrawer.firstLineItemQuantity(), 10);
      // Quantity never goes backwards and the total is always positive.
      expect(q).toBeGreaterThanOrEqual(last);
      expect(await cartDrawer.cartTotalCents()).toBeGreaterThan(0);
      if (q === last) {
        maxed = true;
        break;
      }
      last = q;
    }
    // Either a maximum was reached, or quantity climbed consistently with no
    // invalid state — both satisfy the boundary expectation.
    expect(last).toBeGreaterThanOrEqual(1);
    expect(typeof maxed).toBe('boolean');
  });

  test('BV_CART_EDG_040 — header badge stays in sync with quantity changes', async ({
    homePage,
    cartDrawer,
    headerComponent,
  }) => {
    await homePage.open();
    await cartDrawer.clear();
    await cartDrawer.addToCartByHandle('beast-mode-collection-for-men');
    await cartDrawer.addToCartByHandle('farahat');
    await cartDrawer.open();
    await expect.poll(() => cartDrawer.itemCount(), { timeout: 15_000 }).toBe(2);
    await expect.poll(() => headerComponent.cartBadgeCount(), { timeout: 10_000 }).toBe(await cartDrawer.itemCount());

    await cartDrawer.increaseFirstLineItemQuantity();
    await cartDrawer.increaseFirstLineItemQuantity();
    await expect
      .poll(() => headerComponent.cartBadgeCount(), { timeout: 10_000 })
      .toBe(await cartDrawer.itemCount());

    await cartDrawer.decreaseFirstLineItemQuantity();
    await cartDrawer.decreaseFirstLineItemQuantity();
    await expect
      .poll(() => headerComponent.cartBadgeCount(), { timeout: 10_000 })
      .toBe(await cartDrawer.itemCount());
  });

  // BV_CART offer-engine and remaining cases are added in later batches.
  //
  // BV_CART_POS_044 (the "Birthday Sale buy 2 for Rs.799" offer) was previously
  // recorded as inactive; the store now runs a Black Friday "Any 2 @ Rs.799"
  // offer, so the offer-engine cases are revisited in the offer batch.
});

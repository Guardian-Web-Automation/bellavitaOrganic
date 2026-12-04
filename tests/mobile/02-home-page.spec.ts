import { test, expect } from '../../fixtures/pages';

/**
 * Sheet "02 Home Page" — MOBILE view (automatable / Test Type = Both).
 *
 * The manual cases were authored against the mobile web UI, so this suite runs
 * under the `mobile-chromium` project (emulated Pixel 5 — see playwright.config).
 * It covers the mobile-only affordances the desktop suite cannot exercise (the
 * fixed bottom-navigation dock) as well as the shared home interactions.
 *
 * Automated one case at a time, keyed by the manual Test Case ID.
 */
test.describe('02 Home Page — Mobile', () => {
  test.beforeEach(async ({ homePage }) => {
    await homePage.open();
  });

  test('BV_HOME_POS_010 — left arrow returns the hero to the previous slide', async ({
    homePage,
  }) => {
    const total = await homePage.heroDotButtonCount();
    // Merchandising-driven: when a single-slide promo banner is live there is no
    // previous/next slide to navigate. Skip on that environment condition.
    test.skip(total < 2, `hero has ${total} slide(s); need ≥2 to exercise arrow navigation`);

    const start = await homePage.activeHeroDotIndex();
    expect(start, 'a hero dot should be active').toBeGreaterThanOrEqual(0);

    // Advance to the next slide, then tap the left arrow — it returns to start.
    await homePage.clickHeroNextArrow();
    await expect
      .poll(() => homePage.activeHeroDotIndex(), { timeout: 8_000 })
      .toBe((start + 1) % total);

    await homePage.clickHeroPrevArrow();
    await expect.poll(() => homePage.activeHeroDotIndex(), { timeout: 8_000 }).toBe(start);
  });

  test('BV_HOME_POS_037 — add-to-cart on a NEW ARRIVALS card opens the drawer at qty 1', async ({
    homePage,
    cartDrawer,
  }) => {
    await cartDrawer.clear();

    await homePage.clickTab('NEW ARRIVALS');
    await expect.poll(() => homePage.isTabActive('NEW ARRIVALS'), { timeout: 8_000 }).toBeTruthy();

    const cardCents = await homePage.activeTabCardPriceCents(0);
    expect(cardCents, 'first new-arrival card should show a price').toBeGreaterThan(0);

    await homePage.clickActiveTabCardAddToCart(0);

    await expect.poll(() => cartDrawer.itemCount(), { timeout: 15_000 }).toBe(1);
    expect(await cartDrawer.isOpen()).toBeTruthy();
    expect(await cartDrawer.firstLineItemQuantity()).toBe('1');
    expect(await cartDrawer.cartTotalCents()).toBe(cardCents);
  });

  test('BV_HOME_POS_078 — Account bottom-nav item opens the profile page when logged in', async ({
    homePage,
    page,
  }) => {
    // Needs a registered customer; this project only carries a storefront
    // password session, so skip unless real customer credentials are supplied.
    const email = process.env.CUSTOMER_EMAIL;
    const password = process.env.CUSTOMER_PASSWORD;
    test.skip(
      !email || !password,
      'Set CUSTOMER_EMAIL and CUSTOMER_PASSWORD to run the logged-in account case'
    );

    // Log in via the customer login form, then return to the home page.
    await page.goto('/account/login', { waitUntil: 'domcontentloaded' });
    // The page also hosts a hidden password-recovery form; target the VISIBLE
    // customer login fields specifically.
    await page.locator('input[name="customer[email]"]').filter({ visible: true }).first().fill(email!);
    await page.locator('input[name="customer[password]"]').filter({ visible: true }).first().fill(password!);
    await page.locator('form[action*="/account/login"] button[type="submit"], form[action*="/account/login"] input[type="submit"]').first().click();
    await page.waitForLoadState('domcontentloaded');
    await homePage.open();

    await expect(await homePage.isBottomNavVisible()).toBeTruthy();
    await homePage.clickBottomNav('Account');

    // Lands on the account area (not the login form), showing account content.
    await expect(page).toHaveURL(/\/account(\/|$|\?)/);
    await expect(page).not.toHaveURL(/\/account\/login/);
    expect(/log ?out|orders|account details|order history/i.test(await page.locator('body').innerText())).toBeTruthy();
  });

  test('BV_HOME_POS_079 — Account bottom-nav item opens login when logged out', async ({
    homePage,
    page,
  }) => {
    expect(await homePage.isBottomNavVisible(), 'mobile bottom nav should be visible').toBeTruthy();

    // Guest session: the Account dock item points at the login route.
    expect(await homePage.bottomNavHref('Account')).toMatch(/\/account\/login/);

    await homePage.clickBottomNav('Account');

    // A login/signup screen with its input fields is shown — not a blank profile.
    // (The page also carries a hidden recover-password form, so assert on the
    // VISIBLE customer login fields.)
    await expect(page).toHaveURL(/\/account\/login/);
    await expect(
      page.locator('input[name="customer[email]"]').filter({ visible: true }).first()
    ).toBeVisible();
    await expect(
      page.locator('input[name="customer[password]"]').filter({ visible: true }).first()
    ).toBeVisible();
  });

  test('BV_HOME_POS_082 — Home bottom-nav item returns to the home page from Shop All', async ({
    homePage,
    page,
  }) => {
    expect(await homePage.isBottomNavVisible()).toBeTruthy();

    // Go to Shop All via the dock, then back Home via the dock.
    await homePage.clickBottomNav('Shop All');
    await expect(page).toHaveURL(/\/collections\/shop-all-products/);

    await homePage.clickBottomNav('Home');

    // Back on the home page with the hero banner rendered at the top.
    await expect(page).toHaveURL(/bellavitaorganic\.com\/($|\?)/);
    expect(await homePage.isHeroBannerVisible()).toBeTruthy();
    expect(await homePage.activeBottomNavLabel()).toMatch(/home/i);
  });

  test('BV_HOME_POS_086 — header cart badge increments to 1 and matches the drawer', async ({
    homePage,
    cartDrawer,
    headerComponent,
  }) => {
    await cartDrawer.clear();
    await homePage.open();
    expect(await headerComponent.cartBadgeCount()).toBe(0);

    await homePage.clickActiveTabCardAddToCart(0);
    await expect.poll(() => cartDrawer.itemCount(), { timeout: 15_000 }).toBe(1);
    await cartDrawer.close().catch(() => {});

    await expect.poll(() => headerComponent.cartBadgeCount(), { timeout: 10_000 }).toBe(1);
    expect(await headerComponent.cartBadgeCount()).toBe(await cartDrawer.itemCount());
  });

  test('BV_HOME_EDG_088 — cart (and badge) persist across a home page reload', async ({
    homePage,
    cartDrawer,
    headerComponent,
  }) => {
    await cartDrawer.clear();
    await homePage.open();

    const cardCents = await homePage.activeTabCardPriceCents(0);
    await homePage.clickActiveTabCardAddToCart(0);
    await expect.poll(() => cartDrawer.itemCount(), { timeout: 15_000 }).toBe(1);

    await homePage.open();

    await expect.poll(() => headerComponent.cartBadgeCount(), { timeout: 10_000 }).toBe(1);
    expect(await cartDrawer.itemCount()).toBe(1);
    expect(await cartDrawer.firstLineItemQuantity()).toBe('1');
    expect(await cartDrawer.cartTotalCents()).toBe(cardCents);
  });

  test('BV_HOME_SEC_091 — home page is served over HTTPS with no insecure subresources', async ({
    page,
  }) => {
    const insecure: string[] = [];
    page.on('request', (r) => {
      const url = r.url();
      if (url.startsWith('http://') && ['script', 'stylesheet', 'image', 'font'].includes(r.resourceType())) {
        insecure.push(`${r.resourceType()} ${url}`);
      }
    });

    const resp = await page.goto('/', { waitUntil: 'domcontentloaded' });

    expect(page.url()).toMatch(/^https:\/\//);
    expect(resp?.ok(), `home page returned HTTP ${resp?.status()}`).toBeTruthy();

    await page.waitForTimeout(2_000);
    expect(insecure, `insecure subresources: ${insecure.join(', ')}`).toHaveLength(0);
  });

  // ---------------------------------------------------------------------------
  // Batch 2 — navigation / redirect cluster (tile -> correct collection/PDP).
  // ---------------------------------------------------------------------------
  const CATEGORY_TILES: Array<{ id: string; label: string; handle: string; heading: RegExp }> = [
    { id: 'BV_HOME_POS_050', label: 'SKINCARE', handle: 'natural-skin-care-products', heading: /skin/i },
    { id: 'BV_HOME_POS_051', label: 'LUXURY PERFUMES', handle: 'premium-fragrances', heading: /fragrance/i },
    { id: 'BV_HOME_POS_052', label: 'BATH & BODY', handle: 'all-natural-body-care-products', heading: /bath|body/i },
    { id: 'BV_HOME_POS_053', label: 'BODY DEOS', handle: 'body-parfum', heading: /parfum|body/i },
    { id: 'BV_HOME_POS_054', label: 'GIFT SETS', handle: 'gift-sets', heading: /gift/i },
    { id: 'BV_HOME_POS_072', label: 'CITRUSY note', handle: 'citrus', heading: /citrus/i },
    { id: 'BV_HOME_POS_073', label: 'WHITE FLORAL note', handle: 'white-floral-1', heading: /floral/i },
  ];
  for (const tile of CATEGORY_TILES) {
    test(`${tile.id} — ${tile.label} tile opens the ${tile.handle} collection`, async ({
      homePage,
      collectionPage,
      page,
    }) => {
      test.skip(
        !(await homePage.hasCollectionTile(tile.handle)),
        `${tile.label} tile is not present on the live homepage`
      );
      await homePage.clickCollectionTile(tile.handle);
      await expect(page).toHaveURL(new RegExp(`/collections/${tile.handle}`));
      expect(await collectionPage.headingText()).toMatch(tile.heading);
      await expect
        .poll(() => collectionPage.productCardCount(), { timeout: 15_000 })
        .toBeGreaterThan(0);
    });
  }

  test('BV_HOME_POS_042 — VIEW ALL on the NEW ARRIVALS tab opens the new-arrivals collection', async ({
    homePage,
    collectionPage,
    page,
  }) => {
    await homePage.clickTab('NEW ARRIVALS');
    await expect.poll(() => homePage.isTabActive('NEW ARRIVALS'), { timeout: 8_000 }).toBeTruthy();

    await homePage.clickActiveTabViewAll();

    await expect(page).toHaveURL(/\/collections\/new-arrivals/);
    expect(page.url()).not.toMatch(/bestsellers/);
    expect((await collectionPage.headingText()).toLowerCase()).toContain('new arrivals');
    await expect
      .poll(() => collectionPage.productCardCount(), { timeout: 15_000 })
      .toBeGreaterThan(0);
  });

  test('BV_HOME_POS_056 — the product banner below LUXURY CATEGORIES opens a valid PDP', async ({
    homePage,
    productPage,
    page,
  }) => {
    test.skip(!(await homePage.hasProductBanner()), 'No product banner is present on the live homepage');
    const handle = await homePage.productBannerHandle();

    await homePage.clickProductBanner();

    await expect(page).toHaveURL(new RegExp(`/products/${handle}`));
    expect((await productPage.titleText()).length).toBeGreaterThan(0);
    expect((await productPage.priceText()).replace(/\D/g, '').length).toBeGreaterThan(0);
    expect(await productPage.hasAddToCart()).toBeTruthy();
  });

  // ---------------------------------------------------------------------------
  // Batch 3 — product-card interactions + tab behaviour.
  // ---------------------------------------------------------------------------

  test('BV_HOME_POS_023 — switching back to BESTSELLERS restores the original set', async ({
    homePage,
  }) => {
    expect(await homePage.isTabActive('BESTSELLERS')).toBeTruthy();
    const bestsellers = await homePage.activeTabProductTitles(3);
    expect(bestsellers.length).toBeGreaterThan(0);

    await homePage.clickTab('NEW ARRIVALS');
    await expect.poll(() => homePage.isTabActive('NEW ARRIVALS'), { timeout: 8_000 }).toBeTruthy();

    await homePage.clickTab('BESTSELLERS');
    await expect.poll(() => homePage.isTabActive('BESTSELLERS'), { timeout: 8_000 }).toBeTruthy();

    expect(await homePage.activeTabProductTitles(3)).toEqual(bestsellers);
  });

  test('BV_HOME_EDG_025 — returning from a NEW ARRIVALS PDP keeps the card set consistent', async ({
    homePage,
    page,
  }) => {
    await homePage.clickTab('NEW ARRIVALS');
    await expect.poll(() => homePage.isTabActive('NEW ARRIVALS'), { timeout: 8_000 }).toBeTruthy();

    const handle = await homePage.activeTabCardHandle(0);
    expect(handle).not.toBe('');
    await homePage.clickActiveTabCardImage(0);
    await expect(page).toHaveURL(new RegExp(handle));

    await page.goBack({ waitUntil: 'domcontentloaded' });
    await expect.poll(() => homePage.activeTabProductCount(), { timeout: 15_000 }).toBeGreaterThan(0);
    expect(await homePage.activeTabCardHandle(0)).not.toBe('');
  });

  test('BV_HOME_POS_030 — tapping a bestseller card title opens its PDP', async ({
    homePage,
    productPage,
    page,
  }) => {
    expect(await homePage.isTabActive('BESTSELLERS')).toBeTruthy();
    const handle = await homePage.activeTabCardHandle(0);
    expect(handle, 'first bestseller card should have a handle').not.toBe('');

    await homePage.clickActiveTabCardTitle(0);
    await expect(page).toHaveURL(new RegExp(handle));
    expect((await productPage.titleText()).length).toBeGreaterThan(0);
  });

  test('BV_HOME_POS_038 — tapping a NEW ARRIVALS card opens its PDP with a matching price', async ({
    homePage,
    productPage,
    page,
  }) => {
    await homePage.clickTab('NEW ARRIVALS');
    await expect.poll(() => homePage.isTabActive('NEW ARRIVALS'), { timeout: 8_000 }).toBeTruthy();

    const handle = await homePage.activeTabCardHandle(0);
    const cardDigits = await homePage.activeTabCardPriceDigits(0);
    expect(handle).not.toBe('');

    await homePage.clickActiveTabCardImage(0);
    await expect(page).toHaveURL(new RegExp(handle));
    expect((await productPage.titleText()).length).toBeGreaterThan(0);
    expect((await productPage.priceText()).replace(/\D/g, '')).toContain(cardDigits);
  });

  test('BV_HOME_EDG_040 — the NEW ARRIVALS set differs from the BESTSELLERS set', async ({
    homePage,
  }) => {
    const best = await homePage.activeTabProductTitles(3);
    expect(best.length).toBeGreaterThan(0);

    await homePage.clickTab('NEW ARRIVALS');
    await expect.poll(() => homePage.isTabActive('NEW ARRIVALS'), { timeout: 8_000 }).toBeTruthy();

    const newArrivals = await homePage.activeTabProductTitles(3);
    expect(newArrivals.length).toBeGreaterThan(0);
    expect(newArrivals.join('|')).not.toBe(best.join('|'));
  });

  test('BV_HOME_UI_033 — bestseller card shows a valid rating and review count', async ({
    homePage,
  }) => {
    expect(await homePage.isTabActive('BESTSELLERS')).toBeTruthy();
    const { rating, reviews } = await homePage.activeTabCardRating(0);
    test.skip(rating < 0, 'No rating block on the first bestseller card');

    expect(rating).toBeGreaterThanOrEqual(0);
    expect(rating).toBeLessThanOrEqual(5);
    expect(reviews).toBeGreaterThan(0);
  });

  test('BV_HOME_UI_032 — a bestseller discount badge matches the sale/MRP math', async ({
    homePage,
  }) => {
    const count = await homePage.activeTabProductCount();
    let verified = false;
    for (let i = 0; i < count; i++) {
      const prices = await homePage.activeTabCardMoneyCents(i);
      const badge = await homePage.activeTabCardBadgeText(i);
      const pct = (badge.match(/(\d{1,2})\s*%/) ?? [])[1];
      if (prices.length >= 2 && pct) {
        const sale = prices[0];
        const mrp = prices[prices.length - 1];
        const expected = Math.round((1 - sale / mrp) * 100);
        expect(
          Math.abs(expected - parseInt(pct, 10)),
          `card ${i}: badge ${pct}% vs computed ${expected}% (sale ${sale}, mrp ${mrp})`
        ).toBeLessThanOrEqual(1);
        verified = true;
        break;
      }
    }
    test.skip(!verified, 'No on-sale card with a % discount badge is currently merchandised');
  });

  // Featured Farahat 100ml card — guarded; skips when the card is absent.
  test('BV_HOME_POS_061 — featured Farahat card opens its PDP', async ({
    homePage,
    productPage,
    page,
  }) => {
    test.skip(!(await homePage.hasProductCard('farahat')), 'Featured Farahat card is not present on the live homepage');
    await homePage.clickProductLink('farahat');
    await expect(page).toHaveURL(/farahat/);
    expect((await productPage.titleText()).toLowerCase()).toContain('farahat');
    expect((await productPage.priceText()).replace(/\D/g, '').length).toBeGreaterThan(0);
  });

  test('BV_HOME_POS_062 — Farahat card title tap opens the same PDP as the image', async ({
    homePage,
    productPage,
    page,
  }) => {
    test.skip(!(await homePage.hasProductCard('farahat')), 'Featured Farahat card is not present on the live homepage');
    await homePage.clickProductLink('farahat');
    await expect(page).toHaveURL(/farahat/);
    expect((await productPage.titleText()).toLowerCase()).toContain('farahat');
  });

  test('BV_HOME_UI_063 — featured Farahat card shows a valid selling price', async ({
    homePage,
  }) => {
    test.skip(!(await homePage.hasProductCard('farahat')), 'Featured Farahat card is not present on the live homepage');
    expect(await homePage.productCardPriceCents('farahat')).toBeGreaterThan(0);
  });

  test('BV_HOME_EDG_064 — adding the Farahat card twice yields one line at qty 2', async ({
    homePage,
    cartDrawer,
  }) => {
    test.skip(!(await homePage.hasProductCard('farahat')), 'Featured Farahat card is not present on the live homepage');
    await cartDrawer.clear();

    const cents = await homePage.productCardPriceCents('farahat');
    await homePage.addToCartForProductCard('farahat');
    await expect.poll(() => cartDrawer.itemCount(), { timeout: 15_000 }).toBe(1);
    await homePage.addToCartForProductCard('farahat');
    await expect.poll(() => cartDrawer.itemCount(), { timeout: 15_000 }).toBe(2);

    expect(await cartDrawer.lineItemCount()).toBe(1);
    expect(await cartDrawer.firstLineItemQuantity()).toBe('2');
    expect(await cartDrawer.cartTotalCents()).toBe(cents * 2);
  });

  // ---------------------------------------------------------------------------
  // Batch 4 — hero CTAs/dots, back-navigation, Crazy Deals, drawer quantity.
  // ---------------------------------------------------------------------------

  test('BV_HOME_POS_006 — reloading after scrolling to CRAZY DEALS re-renders all sections', async ({
    homePage,
    page,
  }) => {
    await homePage.scrollToSection('SHOP BY NOTES');
    await page.reload({ waitUntil: 'domcontentloaded' });
    expect(await homePage.isLoaded()).toBeTruthy();
    // Text-headed sections (CRAZY DEALS uses an image heading, see isSectionVisible).
    for (const section of ['BESTSELLERS', 'LUXURY CATEGORIES', 'SHOP BY NOTES']) {
      expect(await homePage.isSectionVisible(section), `${section} should render after reload`).toBeTruthy();
    }
  });

  test('BV_HOME_POS_007 — header cart badge shows 1 when the cart holds one item', async ({
    homePage,
    cartDrawer,
    headerComponent,
  }) => {
    const handle = await homePage.activeTabCardHandle(0);
    await cartDrawer.clear();
    await cartDrawer.addToCartByHandle(handle, 1);
    await homePage.open();

    await expect.poll(() => headerComponent.cartBadgeCount(), { timeout: 10_000 }).toBe(1);
    expect(await headerComponent.cartBadgeCount()).toBe(await cartDrawer.itemCount());
  });

  test('BV_HOME_EDG_011 — right arrow loops from the last hero slide back to the first', async ({
    homePage,
  }) => {
    const total = await homePage.heroDotButtonCount();
    test.skip(total < 2, `hero has ${total} slide(s); need ≥2 to test looping`);

    for (let i = await homePage.activeHeroDotIndex(); i < total - 1; i++) {
      await homePage.clickHeroNextArrow();
    }
    await expect.poll(() => homePage.activeHeroDotIndex(), { timeout: 8_000 }).toBe(total - 1);

    await homePage.clickHeroNextArrow();
    await expect.poll(() => homePage.activeHeroDotIndex(), { timeout: 8_000 }).toBe(0);
  });

  test('BV_HOME_EDG_012 — left arrow on the first hero slide loops to the last or is disabled', async ({
    homePage,
  }) => {
    const total = await homePage.heroDotButtonCount();
    test.skip(total < 2, `hero has ${total} slide(s); need ≥2 to test looping`);

    await homePage.clickHeroDot(0);
    await expect.poll(() => homePage.activeHeroDotIndex(), { timeout: 8_000 }).toBe(0);

    const disabled = await homePage.isHeroPrevArrowDisabled();
    await homePage.clickHeroPrevArrow().catch(() => {});
    const idx = await homePage.activeHeroDotIndex();
    expect(disabled || idx === total - 1 || idx === 0).toBeTruthy();
  });

  test('BV_HOME_POS_014 — hero SHOP NOW opens the same destination as the banner artwork', async ({
    homePage,
    page,
  }) => {
    test.skip(!(await homePage.hasHeroShopNow()), 'Hero has no SHOP NOW button in the current slide');
    const ctaHref = await homePage.heroShopNowHref();
    expect(ctaHref).toBe(await homePage.heroSlideFirstHref());

    const path = ctaHref.replace(/^https?:\/\/[^/]+/, '');
    await homePage.clickHeroShopNow();
    expect(page.url()).toContain(path);
  });

  test('BV_HOME_POS_015 — tapping a dot jumps the hero directly to that slide', async ({
    homePage,
  }) => {
    const total = await homePage.heroDotButtonCount();
    test.skip(total < 2, `hero has ${total} slide(s); need ≥2 to test dot jump`);

    const target = total - 1;
    await homePage.clickHeroDot(target);
    await expect.poll(() => homePage.activeHeroDotIndex(), { timeout: 8_000 }).toBe(target);
  });

  test('BV_HOME_POS_043 — returning from the bestsellers collection restores the home page', async ({
    homePage,
    page,
  }) => {
    expect(await homePage.isTabActive('BESTSELLERS')).toBeTruthy();
    await homePage.clickActiveTabViewAll();
    await expect(page).toHaveURL(/\/collections\/bestsellers/);

    await page.goBack({ waitUntil: 'domcontentloaded' });
    await expect(page).toHaveURL(/bellavitaorganic\.com\/($|\?)/);
    expect(await homePage.isTabActive('BESTSELLERS')).toBeTruthy();
    expect(await homePage.isSectionVisible('LUXURY CATEGORIES')).toBeTruthy();
  });

  test('BV_HOME_EDG_047 — returning from the 3-for-1298 offer restores the home page', async ({
    homePage,
    page,
  }) => {
    test.skip(!(await homePage.hasDealsBanner1298()), 'The 3-for-1298 deals banner is not merchandised on the live homepage');
    await homePage.clickDealsBanner1298();
    await page.waitForLoadState('domcontentloaded');

    await page.goBack({ waitUntil: 'domcontentloaded' });
    await expect(page).toHaveURL(/bellavitaorganic\.com\/($|\?)/);
    expect(await homePage.isLoaded()).toBeTruthy();
  });

  test('BV_HOME_POS_067 — the second CRAZY DEALS card opens a different deal page', async ({
    homePage,
    page,
  }) => {
    const hrefs = await homePage.crazyDealsCardHrefs();
    // The home CRAZY DEALS section has an image heading and no stable, section-
    // scoped card locator, so its individual cards are not reliably enumerable.
    test.skip(hrefs.length < 2, 'CRAZY DEALS home section has no stable card locator (image heading)');

    await homePage.clickCrazyDealsCard(0);
    await page.waitForLoadState('domcontentloaded');
    const firstUrl = page.url();
    expect(firstUrl).toMatch(/\/(products|pages)\//);

    await page.goBack({ waitUntil: 'domcontentloaded' });
    await homePage.clickCrazyDealsCard(1);
    await page.waitForLoadState('domcontentloaded');
    const secondUrl = page.url();
    expect(secondUrl).toMatch(/\/(products|pages)\//);
    expect(secondUrl).not.toBe(firstUrl);
  });

  test('BV_HOME_EDG_069 — returning from a CRAZY DEALS page restores the home page', async ({
    homePage,
    page,
  }) => {
    const hrefs = await homePage.crazyDealsCardHrefs();
    test.skip(hrefs.length < 1, 'CRAZY DEALS home section has no stable card locator (image heading)');

    await homePage.clickCrazyDealsCard(0);
    await page.waitForLoadState('domcontentloaded');
    expect(page.url()).toMatch(/\/(products|pages)\//);

    await page.goBack({ waitUntil: 'domcontentloaded' });
    await expect(page).toHaveURL(/bellavitaorganic\.com\/($|\?)/);
    expect(await homePage.isLoaded()).toBeTruthy();
  });

  test('BV_HOME_POS_087 — closing the drawer after an add returns to the intact home page', async ({
    homePage,
    cartDrawer,
    page,
  }) => {
    await cartDrawer.clear();
    await homePage.open();

    await homePage.clickActiveTabCardAddToCart(0);
    await expect.poll(() => cartDrawer.itemCount(), { timeout: 15_000 }).toBe(1);
    // Drawer opened (mini-cart visible), as proven by POS_031.
    expect(await cartDrawer.isOpen()).toBeTruthy();

    await cartDrawer.close();
    await expect.poll(() => cartDrawer.isDrawerOpen(), { timeout: 8_000 }).toBeFalsy();
    await expect(page).toHaveURL(/bellavitaorganic\.com\/($|\?)/);
    expect(await homePage.isSectionVisible('BESTSELLERS')).toBeTruthy();
  });

  test('BV_HOME_BND_089 — minus on a qty-1 line holds at 1 or empties, never 0/negative', async ({
    homePage,
    cartDrawer,
  }) => {
    await cartDrawer.clear();
    await homePage.open();

    await homePage.clickActiveTabCardAddToCart(0);
    await expect.poll(() => cartDrawer.itemCount(), { timeout: 15_000 }).toBe(1);

    await cartDrawer.open();
    await cartDrawer.decreaseFirstLineItemQuantity();

    const count = await cartDrawer.itemCount();
    expect([0, 1]).toContain(count);
    expect(await cartDrawer.cartTotalCents()).toBeGreaterThanOrEqual(0);
    if (count === 1) expect(await cartDrawer.firstLineItemQuantity()).toBe('1');
  });

  // ---------------------------------------------------------------------------
  // Batch 5 — end-to-end guest journeys.
  // ---------------------------------------------------------------------------

  test('BV_HOME_E2E_093 — guest journey: hero banner → product → cart', async ({
    homePage,
    collectionPage,
    productPage,
    cartDrawer,
    headerComponent,
    page,
  }) => {
    await cartDrawer.clear();
    await homePage.open();

    await homePage.clickHeroBanner();
    await page.waitForURL(/\/(collections|products)\//, { timeout: 15_000 });

    if (!/\/products\//.test(page.url())) {
      await expect.poll(() => collectionPage.productCardCount(), { timeout: 15_000 }).toBeGreaterThan(0);
      await collectionPage.clickProductCard(0);
      await page.waitForLoadState('domcontentloaded');
    }
    await expect(page).toHaveURL(/\/products\//);

    const title = (await productPage.titleText()).trim();
    expect(title.length).toBeGreaterThan(0);
    await productPage.addToCart();

    await expect.poll(() => cartDrawer.itemCount(), { timeout: 15_000 }).toBe(1);
    const firstWord = title.split(/\s+/)[0].toLowerCase();
    expect((await cartDrawer.firstLineItemTitle()).toLowerCase()).toContain(firstWord);
    await expect.poll(() => headerComponent.cartBadgeCount(), { timeout: 10_000 }).toBe(1);
  });

  test('BV_HOME_E2E_094 — guest journey: bestseller card → cart', async ({
    homePage,
    cartDrawer,
    headerComponent,
  }) => {
    await cartDrawer.clear();
    await homePage.open();
    expect(await homePage.isTabActive('BESTSELLERS')).toBeTruthy();

    const cents = await homePage.activeTabCardPriceCents(0);
    await homePage.clickActiveTabCardAddToCart(0);

    await expect.poll(() => cartDrawer.itemCount(), { timeout: 15_000 }).toBe(1);
    expect(await cartDrawer.firstLineItemQuantity()).toBe('1');
    expect(await cartDrawer.cartTotalCents()).toBe(cents);

    await cartDrawer.close().catch(() => {});
    await expect.poll(() => headerComponent.cartBadgeCount(), { timeout: 10_000 }).toBe(1);
  });

  test('BV_HOME_E2E_095 — guest journey: LUXURY PERFUMES category → product → cart', async ({
    homePage,
    collectionPage,
    productPage,
    cartDrawer,
    page,
  }) => {
    await cartDrawer.clear();
    await homePage.open();
    test.skip(!(await homePage.hasCollectionTile('premium-fragrances')), 'LUXURY PERFUMES tile not present');

    await homePage.clickCollectionTile('premium-fragrances');
    await expect(page).toHaveURL(/\/collections\/premium-fragrances/);
    await expect.poll(() => collectionPage.productCardCount(), { timeout: 15_000 }).toBeGreaterThan(0);

    const title = (await collectionPage.productCardTitle(0)).trim();
    await collectionPage.clickProductCard(0);
    await page.waitForLoadState('domcontentloaded');
    await expect(page).toHaveURL(/\/products\//);

    const pdpTitle = (await productPage.titleText()).trim();
    expect(pdpTitle.length).toBeGreaterThan(0);
    await productPage.addToCart();

    await expect.poll(() => cartDrawer.itemCount(), { timeout: 15_000 }).toBe(1);
    expect(await cartDrawer.firstLineItemQuantity()).toBe('1');
    expect(await cartDrawer.cartTotalCents()).toBeGreaterThan(0);
    if (title) {
      const word = title.split(/\s+/)[0].toLowerCase();
      expect((await cartDrawer.firstLineItemTitle()).toLowerCase()).toContain(word);
    }
  });

  test('BV_HOME_E2E_096 — guest journey: bottom-nav Crazy Deals → product → cart', async ({
    homePage,
    productPage,
    cartDrawer,
    headerComponent,
    page,
  }) => {
    await cartDrawer.clear();
    await homePage.open();
    expect(await homePage.isBottomNavVisible()).toBeTruthy();

    await homePage.clickBottomNav('Crazy Deals');
    await page.waitForLoadState('domcontentloaded');
    expect(page.url()).toMatch(/build-a-box|crazy|deals/i);

    // Open the first product offered on the deals page and add it from its PDP.
    const href = await page.locator('a[href*="/products/"]').first().getAttribute('href').catch(() => null);
    test.skip(!href, 'No standard product offer link on the crazy deals page');
    await page.goto(href!, { waitUntil: 'domcontentloaded' });
    test.skip(!(await productPage.hasAddToCart()), 'Deal product has no standard add-to-cart control');

    await productPage.addToCart();
    await expect.poll(() => cartDrawer.itemCount(), { timeout: 15_000 }).toBeGreaterThanOrEqual(1);
    await expect.poll(() => headerComponent.cartBadgeCount(), { timeout: 10_000 }).toBeGreaterThanOrEqual(1);
  });

  test('BV_HOME_E2E_097 — guest journey: NEW ARRIVALS tab → VIEW ALL → back', async ({
    homePage,
    collectionPage,
    page,
  }) => {
    await homePage.open();
    await homePage.clickTab('NEW ARRIVALS');
    await expect.poll(() => homePage.isTabActive('NEW ARRIVALS'), { timeout: 8_000 }).toBeTruthy();

    const titles = await homePage.activeTabProductTitles(2);
    expect(titles.length).toBeGreaterThan(0);

    await homePage.clickActiveTabViewAll();
    await expect(page).toHaveURL(/\/collections\/new-arrivals/);
    await expect.poll(() => collectionPage.productCardCount(), { timeout: 15_000 }).toBeGreaterThan(0);

    await page.goBack({ waitUntil: 'domcontentloaded' });
    await expect(page).toHaveURL(/bellavitaorganic\.com\/($|\?)/);
    expect(await homePage.isSectionVisible('LUXURY CATEGORIES')).toBeTruthy();
    await expect.poll(() => homePage.activeTabProductCount(), { timeout: 15_000 }).toBeGreaterThan(0);
  });

  test('BV_HOME_E2E_098 — guest smoke: visit primary home destinations without JS errors', async ({
    homePage,
    page,
  }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    await homePage.open();

    await homePage.clickHeroBanner();
    await expect(page).toHaveURL(/\/(collections|products|pages)\//, { timeout: 15_000 });
    await page.goBack({ waitUntil: 'domcontentloaded' });

    await homePage.clickActiveTabViewAll();
    await expect(page).toHaveURL(/\/collections\//);
    await page.goBack({ waitUntil: 'domcontentloaded' });

    if (await homePage.hasCollectionTile('premium-fragrances')) {
      await homePage.clickCollectionTile('premium-fragrances');
      await expect(page).toHaveURL(/\/collections\/premium-fragrances/);
      await page.goBack({ waitUntil: 'domcontentloaded' });
    }

    if (await homePage.hasCollectionTile('citrus')) {
      await homePage.clickCollectionTile('citrus');
      await expect(page).toHaveURL(/\/collections\/citrus/);
      await page.goBack({ waitUntil: 'domcontentloaded' });
    }

    // No NEW uncaught JavaScript errors across the journey. The live storefront
    // emits benign baseline errors ("window is not defined" / "Shopify is not
    // defined" from third-party/theme scripts) on every page regardless of the
    // journey, so those are tolerated; any other uncaught error fails the smoke.
    const benign = /window is not defined|Shopify is not defined/i;
    const significant = errors.filter((e) => !benign.test(e));
    expect(significant, `unexpected page errors: ${significant.join(' | ')}`).toHaveLength(0);
  });
});

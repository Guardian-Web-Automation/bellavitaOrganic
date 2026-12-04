import { test, expect } from '../fixtures/pages';

/**
 * Sheet "02 Home Page" — Smoke + High priority cases (Test Type = Both).
 *
 * Automated one case at a time. Cases are keyed by their manual Test Case ID.
 * Viewport target: Desktop Chrome (per project decision). The manual cases were
 * authored against the mobile UI, so mobile-only affordances (hero carousel
 * arrows/dots, the bottom navigation bar) are adapted to their desktop
 * equivalents or noted where they do not exist on desktop.
 */
test.describe('02 Home Page — Smoke', () => {
  test.beforeEach(async ({ homePage }) => {
    await homePage.open();
  });

  test('BV_HOME_POS_001 — home page loads with all major sections rendered', { tag: '@smoke' }, async ({
    homePage,
    page,
  }) => {
    // Loads without an error page.
    await expect(page).toHaveURL(/bellavitaorganic\.com/);
    expect(await homePage.isLoaded()).toBeTruthy();

    // Hero banner is rendered with a non-broken image.
    expect(await homePage.isHeroBannerVisible()).toBeTruthy();
    expect(await homePage.isHeroImageLoaded()).toBeTruthy();

    // Each major content section is rendered with its heading.
    // (The mobile-only bottom navigation bar does not exist on the desktop
    // theme, so it is not asserted here. CRAZY DEALS is rendered with an IMAGE
    // heading — no text/alt in <main> — so it cannot be asserted by text; the
    // text-headed sections below are checked instead.)
    for (const section of ['BESTSELLERS', 'LUXURY CATEGORIES', 'SHOP BY NOTES']) {
      expect(await homePage.isSectionVisible(section), `${section} section should be visible`).toBeTruthy();
    }
  });

  test('BV_HOME_POS_008 — hero banner shows a slide with navigation controls', { tag: '@smoke' }, async ({
    homePage,
  }) => {
    // Hero banner renders its first slide with a decoded image.
    expect(await homePage.isHeroBannerVisible()).toBeTruthy();
    expect(await homePage.isHeroImageLoaded()).toBeTruthy();

    // Navigation affordances are present. The manual case (mobile) expects
    // exactly 4 dot indicators plus left/right arrows; the desktop slider
    // exposes its own control set, so we assert controls exist rather than the
    // mobile-specific count of 4.
    expect(await homePage.heroDotCount(), 'hero should show dot indicators').toBeGreaterThan(0);
    expect(await homePage.heroArrowCount(), 'hero should show navigation arrows').toBeGreaterThan(0);
  });

  test('BV_HOME_POS_009 — right arrow advances the hero to the next slide', async ({
    homePage,
  }) => {
    const total = await homePage.heroDotButtonCount();
    expect(total, 'hero should have dot indicators').toBeGreaterThan(1);

    const before = await homePage.activeHeroDotIndex();
    expect(before, 'a hero dot should be active').toBeGreaterThanOrEqual(0);

    await homePage.clickHeroNextArrow();

    // The active dot advances one position (wrapping at the end). Poll so the
    // slide transition has time to settle.
    await expect
      .poll(() => homePage.activeHeroDotIndex(), { timeout: 8_000 })
      .toBe((before + 1) % total);
  });

  test('BV_HOME_POS_013 — Bright Wonder hero slide opens its PDP at Rs.299', async ({
    homePage,
    productPage,
    page,
  }) => {
    const handle = 'bright-wonder';
    // Guard: the offer slide must still be in the live hero rotation. If the
    // merchandising changes this is an environment/data condition, not a defect.
    test.skip(
      !(await homePage.hasHeroSlideForHandle(handle)),
      'Bright Wonder slide is not present in the current hero rotation'
    );

    await homePage.clickHeroSlideByHandle(handle);

    // Lands on the Bright Wonder PDP, not the home page or a 404.
    await expect(page).toHaveURL(new RegExp(handle));
    expect((await productPage.titleText()).toLowerCase()).toContain('bright wonder');

    // Selling price matches the Rs.299 shown on the banner.
    expect(await productPage.priceText()).toContain('299');
  });

  test('BV_HOME_POS_021 — BESTSELLERS tab is active by default with cards shown', { tag: '@smoke' }, async ({
    homePage,
  }) => {
    // BESTSELLERS is the active tab; NEW ARRIVALS is inactive.
    expect(await homePage.isTabActive('BESTSELLERS')).toBeTruthy();
    expect(await homePage.isTabActive('NEW ARRIVALS')).toBeFalsy();

    // Product cards belonging to the bestsellers set render below the tabs.
    expect(await homePage.activeTabProductCount()).toBeGreaterThan(0);
  });

  test('BV_HOME_POS_022 — NEW ARRIVALS tab activates and refreshes the product set', async ({
    homePage,
  }) => {
    // Baseline: bestsellers titles with BESTSELLERS active.
    expect(await homePage.isTabActive('BESTSELLERS')).toBeTruthy();
    const bestsellerTitles = await homePage.activeTabProductTitles(2);
    expect(bestsellerTitles.length).toBeGreaterThan(0);

    // Switch to NEW ARRIVALS.
    await homePage.clickTab('NEW ARRIVALS');
    await expect
      .poll(() => homePage.isTabActive('NEW ARRIVALS'), { timeout: 8_000 })
      .toBeTruthy();
    expect(await homePage.isTabActive('BESTSELLERS')).toBeFalsy();

    // The carousel refreshes to a different product set.
    const newArrivalTitles = await homePage.activeTabProductTitles(2);
    expect(newArrivalTitles.length).toBeGreaterThan(0);
    expect(newArrivalTitles.join('|')).not.toBe(bestsellerTitles.join('|'));
  });

  test('BV_HOME_POS_029 — tapping a bestseller card image opens its matching PDP', { tag: '@smoke' }, async ({
    homePage,
    productPage,
    page,
  }) => {
    // NOTE: The sheet names "Beast Mode Perfume Gift Set @ Rs.499.00" as the
    // first bestseller card, but live merchandising has changed (the first card
    // is now a different product/price). Rather than hard-code stale data, this
    // asserts the case's invariant: tapping a bestseller card image opens THAT
    // product's PDP with a matching title and price.
    expect(await homePage.isTabActive('BESTSELLERS')).toBeTruthy();

    const handle = await homePage.activeTabCardHandle(0);
    const cardPrice = await homePage.activeTabCardPriceDigits(0);
    expect(handle, 'first bestseller card should have a product handle').not.toBe('');
    expect(cardPrice, 'first bestseller card should show a price').not.toBe('');

    await homePage.clickActiveTabCardImage(0);

    // Lands on that product's PDP with a real title and a matching price.
    await expect(page).toHaveURL(new RegExp(handle));
    expect((await productPage.titleText()).length).toBeGreaterThan(0);
    expect((await productPage.priceText()).replace(/\D/g, '')).toContain(cardPrice);
  });

  test('BV_HOME_POS_031 — add-to-cart on a bestseller card opens the drawer at qty 1', async ({
    homePage,
    cartDrawer,
  }) => {
    // NOTE: As with POS_029 the sheet's specific product/price (Beast Mode
    // Perfume Gift Set @ Rs.499) may differ from live merchandising, so this
    // anchors on the live first bestseller card and its own price.

    // Empty-cart precondition.
    await cartDrawer.clear();

    expect(await homePage.isTabActive('BESTSELLERS')).toBeTruthy();
    const cardCents = await homePage.activeTabCardPriceCents(0);
    expect(cardCents).toBeGreaterThan(0);

    await homePage.clickActiveTabCardAddToCart(0);

    // Cart reflects exactly this one product at quantity 1.
    await expect.poll(() => cartDrawer.itemCount(), { timeout: 15_000 }).toBe(1);
    expect(await cartDrawer.isOpen()).toBeTruthy();
    expect(await cartDrawer.firstLineItemQuantity()).toBe('1');

    // Checkout total equals the card's line price at qty 1 (both in cents).
    expect(await cartDrawer.cartTotalCents()).toBe(cardCents);
  });

  test('BV_HOME_POS_041 — VIEW ALL opens the bestsellers collection with more products', async ({
    homePage,
    collectionPage,
    page,
  }) => {
    expect(await homePage.isTabActive('BESTSELLERS')).toBeTruthy();
    const carouselCount = await homePage.activeTabProductCount();
    expect(carouselCount).toBeGreaterThan(0);

    await homePage.clickActiveTabViewAll();

    // Lands on the bestsellers collection page.
    await expect(page).toHaveURL(/\/collections\/bestsellers/);

    // The collection lists more products than the home carousel showed. Poll so
    // the grid has time to render after the navigation.
    await expect
      .poll(() => collectionPage.productCardCount(), { timeout: 15_000 })
      .toBeGreaterThan(carouselCount);
  });

  // BV_HOME_POS_045 (Buy Any 3 for Rs.1298 deals banner) is intentionally NOT
  // automated: that promotional banner is not present on the live desktop
  // homepage (no matching banner, link, or price text), so there is nothing to
  // exercise. Recorded here for traceability.

  test('BV_HOME_POS_049 — COSMETICS tile opens the cosmetics collection', async ({
    homePage,
    collectionPage,
    page,
  }) => {
    await homePage.clickCollectionTile('cosmetics');

    // Lands on the cosmetics collection with a matching heading and products.
    await expect(page).toHaveURL(/\/collections\/cosmetics/);
    expect((await collectionPage.headingText()).toLowerCase()).toContain('cosmetic');
    await expect
      .poll(() => collectionPage.productCardCount(), { timeout: 15_000 })
      .toBeGreaterThan(0);
  });

  test('BV_HOME_POS_060 — add-to-cart on the featured Farahat card opens the drawer at qty 1', async ({
    homePage,
    cartDrawer,
  }) => {
    const handle = 'farahat';
    test.skip(
      !(await homePage.hasProductCard(handle)),
      'Featured Farahat card is not present on the live homepage'
    );

    await cartDrawer.clear();

    const cardCents = await homePage.productCardPriceCents(handle); // ₹899.00 -> 89900
    expect(cardCents).toBeGreaterThan(0);

    await homePage.addToCartForProductCard(handle);

    // Cart reflects exactly Farahat at quantity 1.
    await expect.poll(() => cartDrawer.itemCount(), { timeout: 15_000 }).toBe(1);
    expect(await cartDrawer.isOpen()).toBeTruthy();
    expect(await cartDrawer.firstLineItemQuantity()).toBe('1');

    // Line/checkout total equals the card price at qty 1 (both in cents).
    expect(await cartDrawer.cartTotalCents()).toBe(cardCents);
  });

  test('BV_HOME_POS_066 — SELF LOVE KIT crazy-deal card opens its deal page', async ({
    homePage,
    page,
  }) => {
    const handle = 'self-love-kit';
    // The live card links to the self-love-kit bundle page (the sheet loosely
    // calls it a "deal page"); assert it navigates to that page, not home/404.
    // This is a custom build-your-box layout with no product__title/h1, so the
    // identity is asserted via URL and the document title.
    await homePage.clickProductLink(handle);

    await expect(page).toHaveURL(new RegExp(handle));
    expect((await page.title()).toLowerCase()).toContain('self love');
  });

  test('BV_HOME_POS_071 — ROSE note tile opens the rose fragrance collection', async ({
    homePage,
    collectionPage,
    page,
  }) => {
    await homePage.clickCollectionTile('rose');

    // Lands on the rose collection with a matching heading and products.
    await expect(page).toHaveURL(/\/collections\/rose/);
    expect((await collectionPage.headingText()).toLowerCase()).toContain('rose');
    await expect
      .poll(() => collectionPage.productCardCount(), { timeout: 15_000 })
      .toBeGreaterThan(0);
  });

  // BV_HOME_POS_076 (Shop All via bottom nav) and BV_HOME_POS_077 (Crazy Deals
  // via bottom nav) are intentionally NOT automated: the bottom navigation bar
  // is a mobile-only affordance and does not exist on the desktop theme, so
  // there is no control to tap. Recorded here for traceability.

  test('BV_HOME_POS_010 — left arrow returns the hero to the previous slide', async ({
    homePage,
  }) => {
    const total = await homePage.heroDotButtonCount();
    // The hero rotation is merchandising-driven; when a single-slide promo banner
    // is live there is no previous/next slide to navigate (as with POS_013's
    // slide-presence guard). Skip rather than fail on that environment condition.
    test.skip(total < 2, `hero has ${total} slide(s); need ≥2 to exercise arrow navigation`);

    const start = await homePage.activeHeroDotIndex();
    expect(start, 'a hero dot should be active').toBeGreaterThanOrEqual(0);

    // Advance one slide, then go back one — the active dot should return to start.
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

    // Drawer opens with exactly this one product at qty 1 and a matching total.
    await expect.poll(() => cartDrawer.itemCount(), { timeout: 15_000 }).toBe(1);
    expect(await cartDrawer.isOpen()).toBeTruthy();
    expect(await cartDrawer.firstLineItemQuantity()).toBe('1');
    expect(await cartDrawer.cartTotalCents()).toBe(cardCents);
  });

  test('BV_HOME_POS_086 — header cart badge increments to 1 and matches the drawer', async ({
    homePage,
    cartDrawer,
    headerComponent,
  }) => {
    // Empty-cart precondition: badge shows 0 / hidden.
    await cartDrawer.clear();
    await homePage.open();
    expect(await headerComponent.cartBadgeCount()).toBe(0);

    // Add the first bestseller card, then close the drawer.
    await homePage.clickActiveTabCardAddToCart(0);
    await expect.poll(() => cartDrawer.itemCount(), { timeout: 15_000 }).toBe(1);
    await cartDrawer.close().catch(() => {});

    // Header badge now reads 1 and matches the drawer's total quantity.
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

    // Reload the home page — the cart lives in the cart cookie, so it survives.
    await homePage.open();

    await expect.poll(() => headerComponent.cartBadgeCount(), { timeout: 10_000 }).toBe(1);
    expect(await cartDrawer.itemCount()).toBe(1);
    expect(await cartDrawer.firstLineItemQuantity()).toBe('1');
    expect(await cartDrawer.cartTotalCents()).toBe(cardCents);
  });

  test('BV_HOME_SEC_091 — home page is served over HTTPS with no insecure subresources', { tag: '@smoke' }, async ({
    page,
  }) => {
    // Capture any insecure (http://) script/style/image/font subresource loaded
    // while the page renders — the browser would otherwise block/warn on these.
    const insecure: string[] = [];
    page.on('request', (r) => {
      const url = r.url();
      if (url.startsWith('http://') && ['script', 'stylesheet', 'image', 'font'].includes(r.resourceType())) {
        insecure.push(`${r.resourceType()} ${url}`);
      }
    });

    const resp = await page.goto('/', { waitUntil: 'domcontentloaded' });

    // Served over HTTPS and not an error page.
    expect(page.url()).toMatch(/^https:\/\//);
    expect(resp?.ok(), `home page returned HTTP ${resp?.status()}`).toBeTruthy();

    // Give late/lazy subresources time to fire, then assert none were insecure.
    await page.waitForTimeout(2_000);
    expect(insecure, `insecure subresources: ${insecure.join(', ')}`).toHaveLength(0);
  });

  // BV_HOME_POS_078 / POS_079 (Account via bottom nav) and BV_HOME_POS_082 (Home
  // via bottom nav) are intentionally NOT automated on desktop: both the bottom
  // navigation dock AND a visible header account entry are mobile-only on this
  // theme (the desktop header exposes no account control — see HeaderComponent),
  // so there is no desktop control to tap. They are automated in the mobile
  // suite (tests/mobile/02-home-page.spec.ts). Recorded here for traceability.

  // ---------------------------------------------------------------------------
  // Batch 2 — navigation / redirect cluster (tile -> correct collection/PDP).
  // ---------------------------------------------------------------------------

  // Luxury Categories tiles + Shop By Notes tiles: each opens its own collection
  // with a matching heading and a populated product grid. (Handles/headings are
  // from the live storefront; guarded with a skip if a tile is not currently
  // merchandised.)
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

    // Bound to the active tab: lands on new-arrivals, NOT the bestsellers page.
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
    // The sheet calls this the "Arabic Range" banner; live merchandising renders
    // a single full-width product banner here (currently the Ultimate Perfume
    // Box). Assert the case's invariant: the banner opens a real PDP, not 404.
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

    // The original bestseller set is restored (same titles, same order).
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

    // Return to the home page — the active tab's cards render and match that tab
    // (consistent, not empty or shuffled).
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

    // The title tap resolves to the same PDP the image tap would (same handle).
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

  test('BV_HOME_UI_033 — bestseller card shows a valid rating and review count', { tag: '@smoke' }, async ({
    homePage,
  }) => {
    expect(await homePage.isTabActive('BESTSELLERS')).toBeTruthy();
    const { rating, reviews } = await homePage.activeTabCardRating(0);
    test.skip(rating < 0, 'No rating block on the first bestseller card');

    // Rating within 0..5 and a positive review count (the sheet's exact 4.7/155
    // is merchandising-specific; the invariant is the valid range + a count).
    expect(rating).toBeGreaterThanOrEqual(0);
    expect(rating).toBeLessThanOrEqual(5);
    expect(reviews).toBeGreaterThan(0);
  });

  test('BV_HOME_UI_032 — a bestseller discount badge matches the sale/MRP math', async ({
    homePage,
  }) => {
    // Only verifiable when a card is actually on sale (two prices) AND shows a
    // "% OFF" badge; otherwise there is no discount to check.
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

  // Featured Farahat 100ml card — guarded: this specific card is merchandised
  // intermittently, so each case skips when the card is absent from the live home.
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

    // One consolidated line at qty 2 with a doubled total — not two lines.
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
    // Either it wrapped to the last slide, or the arrow is disabled / inert.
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
    // scoped card locator (cards are indistinguishable from other product links
    // in <main>), so its individual cards are not reliably enumerable. Tracked.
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
    expect([0, 1]).toContain(count); // never a negative/invalid quantity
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

    // The banner may land on a PDP or a collection; reach a product either way.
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
    // Title consistency collection card -> cart (first significant word).
    if (title) {
      const word = title.split(/\s+/)[0].toLowerCase();
      expect((await cartDrawer.firstLineItemTitle()).toLowerCase()).toContain(word);
    }
  });

  // BV_HOME_E2E_096 (bottom-nav Crazy Deals → deal → cart) is a mobile-only
  // journey — the bottom navigation dock does not exist on the desktop theme.
  // It is automated in the mobile suite. Recorded here for traceability.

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

    // Hero banner -> back.
    await homePage.clickHeroBanner();
    await expect(page).toHaveURL(/\/(collections|products|pages)\//, { timeout: 15_000 });
    await page.goBack({ waitUntil: 'domcontentloaded' });

    // VIEW ALL (active tab) -> back.
    await homePage.clickActiveTabViewAll();
    await expect(page).toHaveURL(/\/collections\//);
    await page.goBack({ waitUntil: 'domcontentloaded' });

    // A LUXURY CATEGORIES tile -> back.
    if (await homePage.hasCollectionTile('premium-fragrances')) {
      await homePage.clickCollectionTile('premium-fragrances');
      await expect(page).toHaveURL(/\/collections\/premium-fragrances/);
      await page.goBack({ waitUntil: 'domcontentloaded' });
    }

    // A SHOP BY NOTES tile -> back.
    if (await homePage.hasCollectionTile('citrus')) {
      await homePage.clickCollectionTile('citrus');
      await expect(page).toHaveURL(/\/collections\/citrus/);
      await page.goBack({ waitUntil: 'domcontentloaded' });
    }

    // No NEW uncaught JavaScript errors across the journey. The live storefront
    // emits benign baseline errors ("window is not defined" / "Shopify is not
    // defined" from third-party/theme scripts) on every page regardless of the
    // journey, so those are tolerated; any other uncaught error fails the smoke.
    // (The 3-for-1298 banner and CRAZY DEALS card sub-steps are omitted — not
    // merchandised / not locatable; see POS_045 and the CRAZY DEALS notes above.)
    const benign = /window is not defined|Shopify is not defined/i;
    const significant = errors.filter((e) => !benign.test(e));
    expect(significant, `unexpected page errors: ${significant.join(' | ')}`).toHaveLength(0);
  });
});

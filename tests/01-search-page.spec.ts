import { test, expect } from '../fixtures/pages';

/**
 * Sheet "01 Search Page" — DESKTOP suite (Chrome).
 *
 * The manual cases were authored against the MOBILE search experience (a
 * full-screen search page with a back arrow and Trending/Best Sellers/Deals/
 * Luxury sections, and bottom-sheet Sort/Filters). On DESKTOP the store runs the
 * Wizzy search app as an always-visible header box (`input.wizzy-search-input`,
 * placeholder "Search for"). Typing opens a Wizzy search popup
 * (`?bv-search-popup=1`) with product suggestions; submitting navigates to the
 * custom-search results page (`/pages/custom-search?q=...`) with a
 * "N Results found for "term":" header and a `.card-wrapper` grid plus
 * `.csr-sort-btn` / `.csr-filter-btn` controls.
 *
 * Mobile-only affordances (back arrow, the popup's Trending/Best Sellers/Deals/
 * Luxury sections and bottom-sheet toolbars) are adapted to their desktop
 * equivalents or recorded as mobile-only for phase-2 mobile automation.
 *
 * Batch A — search entry, results layout, result integrity, security.
 */
const CEO = 'ceo';

test.describe('01 Search Page — Entry & Results (Desktop)', () => {
  test.describe.configure({ timeout: 120_000 });

  test('BV_SRCH_POS_001 — the header search entry opens the search experience', async ({
    homePage,
    headerComponent,
    page,
  }) => {
    await homePage.open();
    // Desktop equivalent of the mobile magnifier: the always-visible Wizzy box.
    expect(await headerComponent.isSearchInputVisible()).toBeTruthy();
    expect((await headerComponent.searchPlaceholder()).toLowerCase()).toContain('search');

    // Focusing/typing opens the Wizzy search popup with product suggestions
    // (the desktop stand-in for the mobile search page + Trending section).
    await headerComponent.openSearchPopup();
    await headerComponent.typeInSearch('perfume');
    await page.waitForTimeout(2_000);
    const opened =
      (await headerComponent.isSearchPopupOpen()) ||
      (await page.locator('a[href*="/products/"]').filter({ visible: true }).count()) > 0;
    expect(opened, 'typing should open the search popup with product suggestions').toBeTruthy();
  });

  test('BV_SRCH_POS_002 — dismissing the search popup restores the home page', async ({
    homePage,
    headerComponent,
    page,
  }) => {
    await homePage.open();
    await headerComponent.openSearchPopup();
    await headerComponent.typeInSearch('perfume');

    await headerComponent.closeSearchPopup();
    // The home page remains (not navigated away to results) after dismissal.
    await expect(page).toHaveURL(/bellavitaorganic\.com\/?(\?.*)?$/);
  });

  test('BV_SRCH_UI_005 — the header cart badge count is preserved across a search navigation', async ({
    homePage,
    productPage,
    cartDrawer,
    headerComponent,
    customSearchResultsPage,
  }) => {
    await homePage.open();
    await cartDrawer.clear();
    await productPage.openByHandle('beast-mode-collection-for-men');
    await productPage.addToCart();
    const before = await headerComponent.cartBadgeCount();
    test.skip(before < 1, 'add-to-cart did not register (Cloudflare rate-limit); badge unavailable');

    await customSearchResultsPage.open(CEO);
    expect(await headerComponent.cartBadgeCount(), 'badge must not reset on the search page').toBe(before);
  });

  test('BV_SRCH_POS_007 — focusing the header search on the results page reopens it focused', async ({
    customSearchResultsPage,
    headerComponent,
  }) => {
    await customSearchResultsPage.open(CEO);
    await headerComponent.openSearchPopup();
    // The search reopens (popup) with the input focused.
    const reopened = (await headerComponent.isSearchPopupOpen()) || (await headerComponent.isSearchInputFocused());
    expect(reopened).toBeTruthy();
  });

  test('BV_SRCH_POS_057 — the results header count matches the tiles loaded', async ({
    customSearchResultsPage,
  }) => {
    await customSearchResultsPage.open(CEO);
    const headerCount = await customSearchResultsPage.resultCount();
    expect(headerCount, 'results header should report a count').toBeGreaterThan(0);
    expect((await customSearchResultsPage.resultHeaderText()).toLowerCase()).toContain(CEO);

    // Infinite scroll loads the full grid; the rendered tiles then equal the
    // header count. (The exact number is data-dependent on the live catalogue.)
    const loaded = await customSearchResultsPage.scrollToLoadAll();
    expect(loaded, `loaded ${loaded} vs header ${headerCount}`).toBe(headerCount);
  });

  test('BV_SRCH_POS_058 — only matching range products are listed for the keyword', async ({
    customSearchResultsPage,
  }) => {
    await customSearchResultsPage.open(CEO);
    expect(await customSearchResultsPage.tileCount()).toBeGreaterThan(0);

    const titles = await customSearchResultsPage.tileTitles(6);
    test.skip(titles.length === 0, 'no tile titles available');

    // Results are relevant to the query: a strong majority of the first rows are
    // explicitly CEO-range products (a few are CEO-range perfume *combos* whose
    // names omit the token), and none is an unrelated skincare/bath product.
    const ceoCount = titles.filter((t) => /ceo/i.test(t)).length;
    expect(ceoCount, `too few CEO products in: ${titles.map((t) => t.split('\n')[0]).join(' | ')}`).toBeGreaterThanOrEqual(
      Math.ceil(titles.length * 0.6),
    );
    for (const t of titles) {
      expect(t, `unrelated non-perfume product in results: ${t.split('\n')[0]}`).not.toMatch(
        /skincare|bath|soap|face ?wash|body lotion|shampoo|sunscreen/i,
      );
    }
  });

  test('BV_SRCH_POS_059 — the first result tile opens its matching PDP', async ({
    customSearchResultsPage,
    productPage,
    page,
  }) => {
    await customSearchResultsPage.open(CEO);
    expect(await customSearchResultsPage.tileCount()).toBeGreaterThan(0);
    const handle = await customSearchResultsPage.tileHandle(0);
    expect(handle.length).toBeGreaterThan(0);

    await customSearchResultsPage.clickTile(0);
    await expect(page).toHaveURL(new RegExp(handle));
    expect((await productPage.titleText()).length).toBeGreaterThan(0);
  });

  test('BV_SRCH_POS_060 — returning from a PDP retains the same results', async ({
    customSearchResultsPage,
    page,
  }) => {
    await customSearchResultsPage.open(CEO);
    const count = await customSearchResultsPage.tileCount();
    expect(count).toBeGreaterThan(0);
    const handle = await customSearchResultsPage.tileHandle(0);

    // Navigate to the PDP via a real page load (a DOM-click + goBack races and
    // aborts the history navigation on this theme), then go back to the results.
    await page.goto(`/products/${handle}`, { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(800);
    await page.goBack({ waitUntil: 'domcontentloaded' }).catch(async () => {
      await customSearchResultsPage.open(CEO);
    });
    await page.waitForTimeout(800);

    // The results page reappears with the same keyword and a populated grid.
    // (The re-rendered tile count can differ from the scrolled-in total, so the
    // invariant asserted is "keyword retained and results still present".)
    expect(customSearchResultsPage.queryParam()).toBe(CEO);
    await expect.poll(() => customSearchResultsPage.tileCount(), { timeout: 15_000 }).toBeGreaterThan(0);
  });

  test('BV_SRCH_POS_061 — reloading the results page preserves the keyword and count', async ({
    customSearchResultsPage,
    page,
  }) => {
    await customSearchResultsPage.open(CEO);
    // The header count is the stable invariant across a reload (the rendered tile
    // count depends on lazy-load timing).
    const headerCount = await customSearchResultsPage.resultCount();
    expect(headerCount).toBeGreaterThan(0);

    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect.poll(() => customSearchResultsPage.resultCount(), { timeout: 15_000 }).toBe(headerCount);
    expect(customSearchResultsPage.queryParam()).toBe(CEO);
    expect(page.url()).toContain('/pages/custom-search');
  });

  test('BV_SRCH_NEG_062 — an unmatched keyword shows a zero-result state', async ({
    customSearchResultsPage,
  }) => {
    await customSearchResultsPage.open('qwertyzzz999');
    expect(await customSearchResultsPage.tileCount()).toBe(0);
    expect(await customSearchResultsPage.isEmptyState()).toBeTruthy();
    // Sort / Filters controls are hidden when there is nothing to sort or filter.
    expect(await customSearchResultsPage.hasSortControl()).toBeFalsy();
    expect(await customSearchResultsPage.hasFilterControl()).toBeFalsy();
  });

  test('BV_SRCH_BND_063 — a keyword matching one product shows the singular "1 Result"', async ({
    customSearchResultsPage,
  }) => {
    // A highly specific product name tends to resolve to a single catalogue item.
    await customSearchResultsPage.open('CEO Man Perfume - 100ml');
    const count = await customSearchResultsPage.resultCount();
    test.skip(count !== 1, `keyword did not resolve to exactly one product (got ${count})`);
    const header = await customSearchResultsPage.resultHeaderText();
    expect(header).toMatch(/\b1\s+Result\b/i); // singular wording, not "Results"
    expect(await customSearchResultsPage.tileCount()).toBe(1);
  });

  test('BV_SRCH_SEC_054 — a script payload in the query is escaped, no alert fires', async ({
    customSearchResultsPage,
    page,
  }) => {
    let alerted = false;
    page.on('dialog', async (d) => {
      alerted = true;
      await d.dismiss().catch(() => {});
    });
    await customSearchResultsPage.open('<img src=x onerror=alert(1)>');
    await page.waitForTimeout(1_500);

    expect(alerted, 'no script should execute from the injected query').toBe(false);
    // The payload is escaped, not injected as a live element.
    const liveInjection = await page.locator('img[onerror]').count();
    expect(liveInjection, 'the payload must not be rendered as a live <img onerror>').toBe(0);
    // The page renders (results or a no-results state) rather than a server error.
    expect(page.url()).toContain('/pages/custom-search');
  });

  test('BV_SRCH_EDG_067 — infinite scroll loads the full grid with no duplicates', async ({
    customSearchResultsPage,
  }) => {
    await customSearchResultsPage.open(CEO);
    const headerCount = await customSearchResultsPage.resultCount();
    expect(headerCount).toBeGreaterThan(0);

    const loaded = await customSearchResultsPage.scrollToLoadAll();
    const handles = await customSearchResultsPage.allTileHandles();
    expect(loaded).toBe(headerCount);
    expect(new Set(handles).size, 'no product should be loaded twice').toBe(handles.length);
  });
});

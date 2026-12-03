import { Page } from '@playwright/test';
import { BasePage } from './BasePage';

/**
 * Wizzy "custom search" results page (/pages/custom-search?q=...).
 *
 * MOBILE flow target. The mobile search popup and trending chips submit here.
 * The page renders a "<N> Results found for "<term>":" header, a product grid of
 * `.card-wrapper` tiles (N tiles), and Sort By / Filters controls.
 */
export class CustomSearchResultsPage extends BasePage {
  // Scope tiles to the Wizzy results grid (ul#csr-grid). A bare `.card-wrapper`
  // also matches cards in other page sections (recommendations etc.) that render
  // after interaction, which would inflate the count.
  private readonly tiles = this.page.locator('#csr-grid .card-wrapper');

  constructor(page: Page) {
    super(page);
  }

  /** The "N Results found for "term":" header text, or '' if absent. */
  async resultHeaderText(): Promise<string> {
    return this.page
      .evaluate(() => {
        const m = document.body.innerText.match(/\d[\d,]*\s*Results?\s*found[^\n]*/i);
        return m ? m[0].trim() : '';
      })
      .catch(() => '');
  }

  /** The N parsed from the results header (0 if none). */
  async resultCount(): Promise<number> {
    const header = await this.resultHeaderText();
    const m = header.match(/([\d,]+)\s*Results?/i);
    return m ? parseInt(m[1].replace(/,/g, ''), 10) : 0;
  }

  /** Number of product tiles rendered in the grid. */
  async tileCount(): Promise<number> {
    return this.tiles.count();
  }

  private nthTile(index: number) {
    return this.tiles.nth(index);
  }

  /** Product handle of the nth tile. */
  async tileHandle(index: number): Promise<string> {
    const href = await this.nthTile(index)
      .locator('a[href*="/products/"]')
      .first()
      .getAttribute('href');
    return (href ?? '').split('/products/')[1]?.split('?')[0] ?? '';
  }

  /** Price in cents shown on the nth tile. */
  async tilePriceCents(index: number): Promise<number> {
    const txt = await this.nthTile(index)
      .locator('.price .money, .money, .price-item')
      .first()
      .innerText()
      .catch(() => '');
    const num = (txt.replace(/,/g, '').match(/\d+(\.\d+)?/) ?? ['0'])[0];
    return Math.round(parseFloat(num) * 100);
  }

  /** Tap the nth product tile's image/link (DOM click follows the real href). */
  async clickTile(index: number): Promise<void> {
    await this.nthTile(index)
      .locator('a[href*="/products/"]')
      .first()
      .evaluate((a) => (a as HTMLAnchorElement).click());
  }

  /** Open the Wizzy custom-search results page for a keyword. */
  async open(term: string): Promise<void> {
    await this.goto(`/pages/custom-search?q=${encodeURIComponent(term)}`);
    await this.tiles
      .first()
      .waitFor({ state: 'visible', timeout: 15_000 })
      .catch(() => {});
    await this.waitForResultCountStable();
  }

  /**
   * The Wizzy header count can render a transient page-one figure before settling
   * on the true total; wait until two consecutive reads agree.
   */
  async waitForResultCountStable(timeoutMs = 8_000): Promise<number> {
    const deadline = Date.now() + timeoutMs;
    let last = await this.resultCount();
    while (Date.now() < deadline) {
      await this.page.waitForTimeout(700);
      const now = await this.resultCount();
      if (now === last && now > 0) return now;
      last = now;
    }
    return last;
  }

  /** Full visible text of the first n product tiles (title included). */
  async tileTitles(n: number): Promise<string[]> {
    const out: string[] = [];
    const count = Math.min(n, await this.tileCount());
    for (let i = 0; i < count; i++) {
      const t = await this.nthTile(i).innerText().catch(() => '');
      out.push(t.replace(/\s+/g, ' ').trim());
    }
    return out;
  }

  /** One product handle per rendered tile (cards expose several links each). */
  async allTileHandles(): Promise<string[]> {
    const count = await this.tiles.count();
    const out: string[] = [];
    for (let i = 0; i < count; i++) {
      const href = await this.nthTile(i)
        .locator('a[href*="/products/"]')
        .first()
        .getAttribute('href')
        .catch(() => '');
      const handle = (href ?? '').split('/products/')[1]?.split('?')[0] ?? '';
      if (handle.length > 0) out.push(handle);
    }
    return out;
  }

  /** Scroll to the bottom repeatedly until the tile count stops growing. */
  async scrollToLoadAll(maxRounds = 12): Promise<number> {
    let prev = -1;
    for (let r = 0; r < maxRounds; r++) {
      const now = await this.tileCount();
      if (now === prev) break;
      prev = now;
      await this.page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
      // Click a "load more" control if the theme uses one rather than auto-load.
      await this.page
        .locator('button, a')
        .filter({ hasText: /load more|show more/i })
        .first()
        .click({ timeout: 1_500 })
        .catch(() => {});
      await this.page.waitForTimeout(1_500);
    }
    return this.tileCount();
  }

  async hasSortControl(): Promise<boolean> {
    return (await this.page.locator('.csr-sort-btn').filter({ visible: true }).count()) > 0;
  }

  async hasFilterControl(): Promise<boolean> {
    return (await this.page.locator('.csr-filter-btn').filter({ visible: true }).count()) > 0;
  }

  /** Zero-result state: no tiles and the page is not erroring. */
  async isEmptyState(): Promise<boolean> {
    if ((await this.tileCount()) > 0) return false;
    const txt = await this.page.evaluate(() => document.body.innerText).catch(() => '');
    return /no results|0 results|nothing|couldn.?t find|no products/i.test(txt);
  }

  /** The query echoed in the current results-page URL. */
  queryParam(): string {
    const m = this.page.url().match(/[?&]q=([^&]*)/);
    return m ? decodeURIComponent(m[1]) : '';
  }

  // --- Sort (#csr-sort-menu with .csr-sort-option[data-sort]) ----------------
  private readonly sortButton = this.page.locator('.csr-sort-btn').first();
  private readonly sortOptions = this.page.locator('.csr-sort-option');

  async openSort(): Promise<void> {
    await this.sortButton.click({ force: true });
    await this.sortOptions.first().waitFor({ state: 'visible', timeout: 5_000 }).catch(() => {});
  }

  async isSortMenuOpen(): Promise<boolean> {
    return this.sortOptions
      .first()
      .isVisible()
      .catch(() => false);
  }

  /** Labels of the sort options (e.g. Relevance, Price: Low to High, …). */
  async sortOptionLabels(): Promise<string[]> {
    return (await this.sortOptions.allInnerTexts().catch(() => [])).map((t) => t.trim()).filter(Boolean);
  }

  /** The currently selected sort label (#csr-sort-label). */
  async currentSortLabel(): Promise<string> {
    return (await this.page.locator('#csr-sort-label').innerText().catch(() => '')).trim();
  }

  /** Select a sort option by its data-sort key and wait for the grid to settle. */
  async selectSort(dataSort: string): Promise<void> {
    const before = await this.firstTileHandle();
    // The option carries a JS click handler; fire it directly so the sort applies
    // whether or not the dropdown is visually expanded.
    await this.page
      .locator(`.csr-sort-option[data-sort="${dataSort}"]`)
      .first()
      .dispatchEvent('click');
    // The grid re-renders; wait for the first tile to change or a brief settle.
    await this.page
      .waitForFunction(
        (prev) => {
          const a = document.querySelector('.card-wrapper a[href*="/products/"]') as HTMLAnchorElement | null;
          return a ? (a.getAttribute('href') || '') !== prev : false;
        },
        before,
        { timeout: 8_000 },
      )
      .catch(() => {});
    await this.page.waitForTimeout(800);
  }

  async closeSort(): Promise<void> {
    if (await this.isSortMenuOpen()) await this.sortButton.click({ force: true });
  }

  private async firstTileHandle(): Promise<string> {
    return (await this.tileHandle(0).catch(() => '')) ?? '';
  }

  // --- Prices / discounts / badges on loaded tiles ---------------------------
  /** Selling price (the lowest money printed) on the nth tile, in cents. */
  async tileSellingCents(index: number): Promise<number> {
    const txt = await this.nthTile(index).innerText().catch(() => '');
    const monies = (txt.match(/₹\s*([\d,]+(?:\.\d+)?)/g) ?? [])
      .map((s) => {
        const num = (s.replace(/,/g, '').match(/\d+(?:\.\d+)?/) ?? ['0'])[0];
        return Math.round(parseFloat(num) * 100);
      })
      .filter((n) => n > 0);
    return monies.length ? Math.min(...monies) : 0;
  }

  /** Selling prices (cents) of the first `limit` tiles. */
  async allTilePricesCents(limit = 10): Promise<number[]> {
    const n = Math.min(limit, await this.tileCount());
    const out: number[] = [];
    for (let i = 0; i < n; i++) out.push(await this.tileSellingCents(i));
    return out.filter((p) => p > 0);
  }

  /** "N% OFF" discount percent per loaded tile (−1 where none shown). */
  async tileDiscountPercents(limit = 10): Promise<number[]> {
    const n = Math.min(limit, await this.tileCount());
    const out: number[] = [];
    for (let i = 0; i < n; i++) {
      const txt = await this.nthTile(i).innerText().catch(() => '');
      const m = txt.match(/(\d{1,2})\s*%\s*off/i);
      out.push(m ? parseInt(m[1], 10) : -1);
    }
    return out;
  }

  /** Whether the nth tile carries a badge matching the given text. */
  async tileHasBadge(index: number, text: RegExp): Promise<boolean> {
    const txt = await this.nthTile(index)
      .locator('.card__badge, [class*="badge" i], [class*="tag" i]')
      .allInnerTexts()
      .catch(() => [] as string[]);
    return txt.some((t) => text.test(t));
  }

  // --- Filters (#csrf-popup, label.csrf-item > input[data-filter][value]) -----
  private readonly filterButton = this.page.locator('.csr-filter-btn').first();
  private readonly filterPopup = this.page.locator('#csrf-popup').first();

  async openFilters(): Promise<void> {
    const itemsReady = async () =>
      this.page
        .waitForFunction(() => document.querySelectorAll('#csrf-popup .csrf-item').length > 0, undefined, {
          timeout: 10_000,
        })
        .then(() => true)
        .catch(() => false);

    await this.filterButton.click({ force: true });
    await this.filterPopup.waitFor({ state: 'visible', timeout: 6_000 }).catch(() => {});
    // The facet items render lazily via an API that can be slow/throttled under
    // rapid runs; if they don't populate, re-toggle the panel once.
    if (!(await itemsReady())) {
      await this.filterButton.click({ force: true }).catch(() => {}); // close
      await this.page.waitForTimeout(1_200);
      await this.filterButton.click({ force: true }).catch(() => {}); // re-open
      await this.filterPopup.waitFor({ state: 'visible', timeout: 6_000 }).catch(() => {});
      await itemsReady();
    }
  }

  /** Number of currently-ticked filter checkboxes. */
  async checkedFilterCount(): Promise<number> {
    return this.page.locator('#csrf-popup input[type="checkbox"]:checked').count().catch(() => 0);
  }

  async isFilterPanelOpen(): Promise<boolean> {
    return this.filterPopup.isVisible().catch(() => false);
  }

  async closeFilters(): Promise<void> {
    await this.page.locator('#csrf-close').first().click({ force: true }).catch(() => {});
    await this.page.waitForTimeout(500);
  }

  async hasFilterCloseIcon(): Promise<boolean> {
    return (await this.page.locator('#csrf-close').count()) > 0;
  }

  /** Section heads shown in the filter popup (Product Type, Gender, …). */
  async filterSectionHeads(): Promise<string[]> {
    return (await this.filterPopup.locator('.csrf-section-head').allInnerTexts().catch(() => []))
      .map((t) => t.trim())
      .filter(Boolean);
  }

  private filterItem(dataFilter: string, value: string) {
    return this.filterPopup
      .locator(`label.csrf-item:has(input[data-filter="${dataFilter}"][value="${value}"])`)
      .first();
  }

  /** The facet count (N) shown next to a filter item, or -1 if absent. */
  async facetCount(dataFilter: string, value: string): Promise<number> {
    const txt = await this.filterItem(dataFilter, value).innerText().catch(() => '');
    const m = txt.match(/\((\d+)\)/);
    return m ? parseInt(m[1], 10) : -1;
  }

  /** All {value, count} items in a given filter section. */
  async filterItemsOf(dataFilter: string): Promise<{ value: string; count: number }[]> {
    return this.filterPopup
      .locator(`label.csrf-item:has(input[data-filter="${dataFilter}"])`)
      .evaluateAll((labels) =>
        labels.map((l) => {
          const input = l.querySelector('input') as HTMLInputElement;
          const m = (l.textContent || '').match(/\((\d+)\)/);
          return { value: input?.getAttribute('value') || '', count: m ? parseInt(m[1], 10) : -1 };
        }),
      )
      .catch(() => [] as { value: string; count: number }[]);
  }

  async isFilterChecked(dataFilter: string, value: string): Promise<boolean> {
    return this.filterPopup
      .locator(`input[data-filter="${dataFilter}"][value="${value}"]`)
      .first()
      .isChecked()
      .catch(() => false);
  }

  /** Tick/untick a filter and wait for the results header to settle. */
  async toggleFilter(dataFilter: string, value: string): Promise<void> {
    const before = await this.resultCount();
    const item = this.filterItem(dataFilter, value);
    await item.scrollIntoViewIfNeeded().catch(() => {});
    // Fire the checkbox's change handler directly (items lower in the popup can
    // be outside the scroll viewport and fail a normal click).
    const input = item.locator('input[type="checkbox"]').first();
    await input.dispatchEvent('click').catch(async () => {
      await item.click({ force: true }).catch(() => {});
    });
    await this.page
      .waitForFunction(
        (prev) => {
          const m = (document.body.innerText.match(/([\d,]+)\s*Results?/i) || [])[1];
          const now = m ? parseInt(m.replace(/,/g, ''), 10) : -1;
          return now !== prev;
        },
        before,
        { timeout: 8_000 },
      )
      .catch(() => {});
    await this.waitForResultCountStable(5_000);
  }

  async filterBadgeCount(): Promise<number> {
    const el = this.page.locator('#csr-filter-badge').first();
    if ((await el.count()) === 0) return 0;
    const visible = await el.isVisible().catch(() => false);
    if (!visible) return 0;
    const txt = (await el.innerText().catch(() => '')).trim();
    const m = txt.match(/\d+/);
    return m ? parseInt(m[0], 10) : 0;
  }
}

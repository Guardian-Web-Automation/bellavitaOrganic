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
  private readonly tiles = this.page.locator('.card-wrapper');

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

  /** Open the Sort control (desktop: button.csr-sort-btn). */
  async openSort(): Promise<void> {
    await this.page.locator('.csr-sort-btn').first().click({ force: true });
  }

  /** Open the Filters control (desktop: button.csr-filter-btn). */
  async openFilters(): Promise<void> {
    await this.page.locator('.csr-filter-btn').first().click({ force: true });
  }
}

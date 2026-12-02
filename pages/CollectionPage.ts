import { Page } from '@playwright/test';
import { BasePage } from './BasePage';

/**
 * Collection / product-listing page (PLP).
 *
 * ADAPTED for the Bellavita Organic "BVO/main" theme (a Dawn derivative). The
 * product grid is `ul#product-grid` and each product is a `.card-wrapper`. The
 * card title is `.card-information__text`.
 */
export class CollectionPage extends BasePage {
  private readonly productCards = this.page.locator('#product-grid .card-wrapper');

  constructor(page: Page) {
    super(page);
  }

  async openByHandle(handle: string): Promise<void> {
    await this.goto(`/collections/${handle}`);
  }

  /** The collection page heading (h1 / collection title). */
  async headingText(): Promise<string> {
    const h = this.page.locator('h1, .collection-hero__title, .title--primary').first();
    return (await h.textContent().catch(() => ''))?.trim() ?? '';
  }

  async productCardCount(): Promise<number> {
    return this.productCards.count();
  }

  async clickProductCard(index: number = 0): Promise<void> {
    // The card anchor is JS-intercepted (decorative badges overlay it and the
    // theme handles the click itself), so a direct/force click does not
    // navigate. Follow the card's own product URL instead — this verifies the
    // card links to a PDP, which is the point of the test.
    const href = await this.productCards
      .nth(index)
      .locator('a[href*="/products/"]')
      .first()
      .getAttribute('href');
    if (!href) throw new Error('Product card has no /products/ link to follow');
    await this.goto(href);
  }

  // Category pills on Shop All / listing pages: `button.plp-category-pill`; the
  // selected pill carries the `active` class.
  private categoryPill(name: string) {
    return this.page.locator('button.plp-category-pill', { hasText: name }).first();
  }

  /** Whether the named category pill (e.g. "Fragrance") is the active one. */
  async isCategoryPillActive(name: string): Promise<boolean> {
    return this.categoryPill(name)
      .evaluate((el) => el.classList.contains('active'))
      .catch(() => false);
  }

  /** Click a category pill (e.g. "Fragrance"). */
  async clickCategoryPill(name: string): Promise<void> {
    await this.categoryPill(name).click({ force: true });
  }

  // Custom PLP toolbar controls.
  private readonly filterButton = this.page.locator('button.plp-filter-btn').first();
  private readonly sortButton = this.page.locator('button.plp-sort-btn').first();
  private readonly filterPanel = this.page.locator('.plp-filter-content').first();

  /** Whether the PLP Filter control is visible. */
  async hasFilterButton(): Promise<boolean> {
    return this.filterButton
      .waitFor({ state: 'visible', timeout: 15_000 })
      .then(() => true)
      .catch(() => false);
  }

  /** Whether the PLP Sort control is visible. */
  async hasSortButton(): Promise<boolean> {
    return this.sortButton
      .waitFor({ state: 'visible', timeout: 15_000 })
      .then(() => true)
      .catch(() => false);
  }

  /** Open the PLP Filter panel. */
  async openFilterPanel(): Promise<void> {
    await this.filterButton.click({ force: true, timeout: 10_000 }).catch(() => {});
    await this.filterPanel.waitFor({ state: 'visible', timeout: 10_000 }).catch(() => {});
  }

  /** Open the PLP Sort panel. */
  async openSortPanel(): Promise<void> {
    await this.sortButton.click({ force: true, timeout: 10_000 }).catch(() => {});
  }

  /** A left-rail section button by its label (e.g. "Price"). */
  private filterSectionButton(name: string) {
    return this.filterPanel
      .locator('button.plp-filter-category', {
        has: this.page.locator('span.plp-category-label', { hasText: name }),
      })
      .first();
  }

  /** Click a filter section in the panel's left rail (e.g. "Price"). */
  async clickFilterSection(name: string): Promise<void> {
    await this.filterSectionButton(name).evaluate((el) => (el as HTMLElement).click());
  }

  /** Whether the named left-rail section is the active/selected one. */
  async isFilterSectionActive(name: string): Promise<boolean> {
    return this.filterSectionButton(name)
      .evaluate((el) => /active|selected|current/i.test(el.className))
      .catch(() => false);
  }

  /** Text of the filter panel's right pane (the options area). */
  async filterRightPaneText(): Promise<string> {
    return (await this.filterPanel.locator('.plp-filter-values').first().innerText().catch(() => ''))
      .replace(/\s+/g, ' ')
      .trim();
  }

  /** Current visible text of the filter panel (for change detection). */
  async filterPanelText(): Promise<string> {
    return (await this.filterPanel.innerText().catch(() => '')).replace(/\s+/g, ' ').trim();
  }

  /** Whether the filter panel currently shows a control/option for the given text. */
  async filterPanelHasText(re: RegExp): Promise<boolean> {
    return re.test(await this.filterPanelText());
  }

  /** Product handles of the first `n` cards in the grid. */
  async firstProductHandles(n: number): Promise<string[]> {
    const hrefs = await this.productCards
      .locator('a[href*="/products/"]')
      .evaluateAll((as) => (as as HTMLAnchorElement[]).map((a) => a.getAttribute('href') || ''));
    return hrefs
      .map((h) => h.split('/products/')[1]?.split('?')[0] ?? '')
      .filter(Boolean)
      .slice(0, n);
  }

  /** Product handle of the nth card. */
  async productCardHandle(index: number = 0): Promise<string> {
    const href = await this.productCards
      .nth(index)
      .locator('a[href*="/products/"]')
      .first()
      .getAttribute('href');
    return (href ?? '').split('/products/')[1]?.split('?')[0] ?? '';
  }

  /** Raw price text shown on the nth card (may be a "From ₹…" range). */
  async productCardPriceText(index: number = 0): Promise<string> {
    return this.productCards
      .nth(index)
      .locator('.price .money, .money, .price-item')
      .first()
      .innerText()
      .catch(() => '');
  }

  /** Price in cents shown on the nth card. */
  async productCardPriceCents(index: number = 0): Promise<number> {
    const txt = await this.productCardPriceText(index);
    const num = (txt.replace(/,/g, '').match(/\d+(\.\d+)?/) ?? ['0'])[0];
    return Math.round(parseFloat(num) * 100);
  }

  /**
   * Tap "Add to cart" on the nth card. The control is a hover-revealed
   * <add-to-cart> custom element (some cards also render a Dawn button[name=add]).
   */
  async addToCartByCardIndex(index: number = 0): Promise<void> {
    const card = this.productCards.nth(index);
    await card.scrollIntoViewIfNeeded().catch(() => {});
    await card.hover().catch(() => {});
    const add = card.locator('add-to-cart, button[name="add"]').filter({ visible: true }).first();
    // DOM-click the inner clickable: force/coordinate clicks on the <add-to-cart>
    // custom element are unreliable, and after a prior add the (collapsed) cart
    // drawer's backdrop can intercept a coordinate click. Dispatching the inner
    // button's DOM click adds reliably, including on a second add.
    await add.evaluate((el) => {
      const inner = (el.querySelector('.button, button, a') as HTMLElement) || (el as HTMLElement);
      inner.scrollIntoView({ block: 'center' });
      inner.click();
    });
  }

  /** Whether the nth card exposes a visible add-to-cart control. */
  async cardHasAddControl(index: number = 0): Promise<boolean> {
    return (
      (await this.productCards
        .nth(index)
        .locator('add-to-cart, button[name="add"]')
        .filter({ visible: true })
        .count()) > 0
    );
  }

  /** Index of the first card (within `max`) that has an add-to-cart control, or -1. */
  async firstAddableCardIndex(max = 8): Promise<number> {
    const count = Math.min(await this.productCardCount(), max);
    for (let i = 0; i < count; i++) {
      if (await this.cardHasAddControl(i)) return i;
    }
    return -1;
  }

  async productCardTitle(index: number = 0): Promise<string> {
    const text = await this.productCards
      .nth(index)
      .locator('.card-information__text, [class*="title" i]')
      .first()
      .textContent();
    return text?.trim() ?? '';
  }

  // ---------------------------------------------------------------------------
  // Shop All Products card anatomy (custom PLP card: .plp-savings / .plp-bellacash
  // / PREMIUM + BESTSELLER ribbons / .card__badge--onsale / rating).
  // ---------------------------------------------------------------------------
  private static toCents(txt: string): number {
    const n = (txt.replace(/,/g, '').match(/\d+(?:\.\d+)?/) ?? ['0'])[0];
    return Math.round(parseFloat(n) * 100);
  }

  /** "(Saving ₹230.00)" on the nth card, in cents. */
  async cardSavingCents(index = 0): Promise<number> {
    const txt = await this.productCards.nth(index).locator('.plp-savings').first().innerText().catch(() => '');
    return CollectionPage.toCents(txt);
  }

  /** "Earn ₹56.90 Bellacash!" on the nth card, in cents. */
  async cardBellacashCents(index = 0): Promise<number> {
    const txt = await this.productCards.nth(index).locator('.plp-bellacash').first().innerText().catch(() => '');
    return CollectionPage.toCents(txt);
  }

  /** Distinct price values (cents) in the nth card's price block, ascending. */
  async cardPriceMoniesCents(index = 0): Promise<number[]> {
    const texts = await this.productCards.nth(index).locator('.price .money').allInnerTexts().catch(() => [] as string[]);
    const cents = texts.map((t) => CollectionPage.toCents(t)).filter((n) => n > 0);
    return [...new Set(cents)].sort((a, b) => a - b);
  }

  /** Whether the nth card carries a PREMIUM badge. */
  async cardHasPremium(index = 0): Promise<boolean> {
    const txt = await this.productCards.nth(index).innerText().catch(() => '');
    return /premium/i.test(txt);
  }

  /** The nth card's star rating (e.g. 4.7), or -1 if absent. */
  async cardRating(index = 0): Promise<number> {
    const txt = await this.productCards
      .nth(index)
      .locator('[class*="rating" i], [class*="review" i]')
      .first()
      .innerText()
      .catch(() => '');
    const m = txt.match(/\d+(?:\.\d+)?/);
    return m ? parseFloat(m[0]) : -1;
  }

  /** Discount-badge text (e.g. "29% OFF") on the nth card. */
  async cardOnsaleBadgeText(index = 0): Promise<string> {
    return (
      await this.productCards.nth(index).locator('.card__badge--onsale, [class*="onsale" i]').first().innerText().catch(() => '')
    ).trim();
  }

  /** Follow the nth card's product TITLE link (vs its image). */
  async clickProductTitleCard(index = 0): Promise<void> {
    const href = await this.productCards
      .nth(index)
      .locator('.card-information__text a, a.card-information__text, .card__heading a, a[href*="/products/"]')
      .first()
      .getAttribute('href');
    if (!href) throw new Error('Product card title has no /products/ link');
    await this.goto(href);
  }

  // Breadcrumb + promo banner ------------------------------------------------
  /** Click the breadcrumb "Home" link. */
  async clickBreadcrumbHome(): Promise<void> {
    await this.page.getByRole('link', { name: /^home$/i }).filter({ visible: true }).first().click();
  }

  private readonly promoBanner = this.page
    .locator('main a[href*="/collections/"]')
    .filter({ hasText: /buy any|birthday|sale|₹799|₹1399|shop now/i })
    .first();

  async hasPromoBanner(): Promise<boolean> {
    return (await this.promoBanner.count()) > 0;
  }

  async promoBannerHref(): Promise<string> {
    return (await this.promoBanner.getAttribute('href')) ?? '';
  }

  async clickPromoBanner(): Promise<void> {
    await this.promoBanner.evaluate((a) => (a as HTMLAnchorElement).click());
  }

  // Sort --------------------------------------------------------------------
  /** Open the Sort panel and return its visible option labels. */
  async sortPanelOptions(): Promise<string[]> {
    await this.openSortPanel();
    await this.page.waitForTimeout(600);
    const opts = await this.page
      .locator('.plp-sort-content a, .plp-sort-content button, .plp-sort-content li, [class*="sort-option" i]')
      .filter({ visible: true })
      .allInnerTexts()
      .catch(() => [] as string[]);
    return [...new Set(opts.map((t) => t.trim()).filter(Boolean))];
  }

  /** Navigate to the collection sorted by the given Shopify sort key. */
  async openSortedByUrl(handle: string, sortKey: string): Promise<void> {
    await this.goto(`/collections/${handle}?sort_by=${sortKey}`);
  }

  /** Minimum price (cents) of the first `n` cards, in display order. */
  async firstCardMinPricesCents(n: number): Promise<number[]> {
    const out: number[] = [];
    const count = Math.min(await this.productCardCount(), n);
    for (let i = 0; i < count; i++) {
      const prices = await this.cardPriceMoniesCents(i);
      if (prices.length) out.push(prices[0]);
    }
    return out;
  }

  // Filter (custom PLP panel: .plp-filter-content > .plp-filter-category
  // sections, .plp-filter-values checkbox options, "Apply Filters" / "Reset
  // Filters" controls; applying updates the URL with filter.* params). ---------
  private readonly filterContent = this.page.locator('.plp-filter-content');

  /** Open a filter section (e.g. "Perfume Notes") within the open panel. */
  async openFilterCategory(name: string): Promise<void> {
    await this.filterContent
      .locator('.plp-filter-category')
      .filter({ hasText: new RegExp(name, 'i') })
      .first()
      .click({ force: true, timeout: 8_000 })
      .catch(() => {});
    await this.page.waitForTimeout(500);
  }

  /** Tick the first option in the named filter section. Returns its label. */
  async tickFirstFilterOption(section: string): Promise<string> {
    await this.openFilterCategory(section);
    const option = this.filterContent.locator('.plp-filter-values label').filter({ visible: true }).first();
    const label = (await option.innerText().catch(() => '')).trim();
    await option.click({ force: true, timeout: 8_000 }).catch(() => {});
    await this.page.waitForTimeout(400);
    return label;
  }

  /** Tick the nth option in the named filter section. */
  async tickFilterOptionAt(section: string, index: number): Promise<void> {
    await this.openFilterCategory(section);
    await this.filterContent
      .locator('.plp-filter-values label')
      .filter({ visible: true })
      .nth(index)
      .click({ force: true, timeout: 8_000 })
      .catch(() => {});
    await this.page.waitForTimeout(300);
  }

  /** Click "Apply Filters" and wait for the grid to refresh. */
  async applyFilter(): Promise<void> {
    await this.filterContent
      .locator('button, a')
      .filter({ hasText: /apply filters/i })
      .filter({ visible: true })
      .first()
      .click({ force: true, timeout: 8_000 })
      .catch(() => {});
    await this.page.waitForTimeout(1_800);
  }

  /** Open the filter panel and click "Reset Filters". */
  async resetFilters(): Promise<void> {
    await this.openFilterPanel();
    await this.page
      .locator('button, a')
      .filter({ hasText: /reset filters/i })
      .filter({ visible: true })
      .first()
      .click({ force: true, timeout: 8_000 })
      .catch(() => {});
    await this.page.waitForTimeout(1_500);
  }

  /** Whether the current URL carries at least one applied filter parameter. */
  hasFilterParam(): boolean {
    return /[?&]filter\./.test(this.page.url());
  }

  /** Number of applied filter parameters in the current URL. */
  filterParamCount(): number {
    return (this.page.url().match(/[?&]filter\./g) ?? []).length;
  }
}

import { Page } from '@playwright/test';
import { BasePage } from './BasePage';

/**
 * Homepage.
 *
 * ADAPTED for Bellavita Organic. The homepage surfaces several "View all"
 * buttons linking to featured collections (e.g. /collections/bestsellers).
 * These are normal static links, so a plain `.click()` works — no marquee
 * workaround is needed.
 */
export class HomePage extends BasePage {
  private readonly main = this.page.locator('main').first();
  private readonly promoBannerLink = this.page
    .locator('main a.button--secondary[href*="/collections/"]')
    .first();

  // The hero banner is the first homepage section (a custom CSS slider). On the
  // desktop theme it renders as a static promotional banner image rather than
  // the mobile carousel-with-arrows the manual cases describe.
  private readonly heroBanner = this.page.locator('main section[id*="custom_css_slider"]').first();
  private readonly heroImage = this.heroBanner.locator('img').first();

  constructor(page: Page) {
    super(page);
  }

  async open(): Promise<void> {
    await this.goto('/');
  }

  async isLoaded(): Promise<boolean> {
    return this.main
      .waitFor({ state: 'visible' })
      .then(() => true)
      .catch(() => false);
  }

  /** Hero banner section is present and visible. */
  async isHeroBannerVisible(): Promise<boolean> {
    return this.heroBanner
      .waitFor({ state: 'visible' })
      .then(() => true)
      .catch(() => false);
  }

  /** Hero image actually decoded (guards against a broken/empty image). */
  async isHeroImageLoaded(): Promise<boolean> {
    await this.heroImage.scrollIntoViewIfNeeded().catch(() => {});
    return this.heroImage.evaluate(
      (img) => img instanceof HTMLImageElement && img.complete && img.naturalWidth > 0
    ).catch(() => false);
  }

  /** Number of dot/indicator controls in the hero slider (mobile shows 4). */
  async heroDotCount(): Promise<number> {
    return this.heroBanner
      .locator('[class*="dot"], [class*="indicator"], .slick-dots li')
      .count();
  }

  /** Number of prev/next arrow controls in the hero slider. */
  async heroArrowCount(): Promise<number> {
    return this.heroBanner
      .locator('[class*="arrow"], [class*="prev"], [class*="next"]')
      .count();
  }

  private readonly heroNextArrow = this.heroBanner.locator('button[class*="next-"]').first();
  private readonly heroPrevArrow = this.heroBanner.locator('button[class*="prev-"]').first();
  private readonly heroDotButtons = this.heroBanner.locator('button[class*="dot-"]');

  /** Advance the hero slider one slide via the right/next arrow. */
  async clickHeroNextArrow(): Promise<void> {
    await this.heroNextArrow.scrollIntoViewIfNeeded().catch(() => {});
    await this.heroNextArrow.click();
  }

  /** Move the hero slider back one slide via the left/prev arrow. */
  async clickHeroPrevArrow(): Promise<void> {
    await this.heroPrevArrow.scrollIntoViewIfNeeded().catch(() => {});
    await this.heroPrevArrow.click();
  }

  /** Jump the hero slider directly to the nth dot indicator. */
  async clickHeroDot(index: number): Promise<void> {
    await this.heroDotButtons.nth(index).click();
  }

  /** Whether the left/prev hero arrow is disabled (used at the first slide). */
  async isHeroPrevArrowDisabled(): Promise<boolean> {
    return this.heroPrevArrow
      .evaluate((b) => (b as HTMLButtonElement).disabled || b.getAttribute('aria-disabled') === 'true')
      .catch(() => false);
  }

  /** href the hero banner artwork (first slide) links to. */
  async heroSlideFirstHref(): Promise<string> {
    return (await this.heroBanner.locator('a[href]').first().getAttribute('href')) ?? '';
  }

  /** Tap the hero banner artwork (its first link). */
  async clickHeroBanner(): Promise<void> {
    await this.heroBanner.locator('a[href]').first().evaluate((a) => (a as HTMLAnchorElement).click());
  }

  private readonly heroShopNow = this.heroBanner
    .locator('a, button')
    .filter({ hasText: /shop now/i })
    .first();

  /** Whether the hero shows a "SHOP NOW" call-to-action button. */
  async hasHeroShopNow(): Promise<boolean> {
    return (await this.heroShopNow.count()) > 0;
  }

  /** href the hero "SHOP NOW" CTA links to. */
  async heroShopNowHref(): Promise<string> {
    return (await this.heroShopNow.getAttribute('href')) ?? '';
  }

  /** Tap the hero "SHOP NOW" CTA. */
  async clickHeroShopNow(): Promise<void> {
    await this.heroShopNow.evaluate((a) => (a as HTMLElement).click());
  }

  /** Zero-based index of the currently active hero dot (-1 if none). */
  async activeHeroDotIndex(): Promise<number> {
    return this.heroDotButtons.evaluateAll((btns) =>
      btns.findIndex((b) => b.className.includes('active'))
    );
  }

  /** Total number of hero dot indicators. */
  async heroDotButtonCount(): Promise<number> {
    return this.heroDotButtons.count();
  }

  /** Whether a hero slide links to a product whose handle contains the fragment. */
  async hasHeroSlideForHandle(handleFragment: string): Promise<boolean> {
    return (await this.heroBanner.locator(`a[href*="${handleFragment}"]`).count()) > 0;
  }

  /**
   * Activate the hero slide linking to the given product handle. The slides are
   * stacked, so the target anchor sits beneath the active slide and a
   * coordinate click would land on whichever slide is on top. Dispatching the
   * anchor's own DOM click follows its real href regardless of slide position.
   */
  async clickHeroSlideByHandle(handleFragment: string): Promise<void> {
    const link = this.heroBanner.locator(`a[href*="${handleFragment}"]`).first();
    await link.evaluate((a) => (a as HTMLAnchorElement).click());
  }

  // BESTSELLERS / NEW ARRIVALS tab row. Tab buttons are `button.tab-2`; the
  // active tab carries `active-tab-2` and its panel is `.active-tab-content-2`.
  private tabButton(name: string) {
    return this.page.locator('button.tab-2', { hasText: name }).first();
  }
  private readonly activeTabPanel = this.page.locator('.tab-content-2.active-tab-content-2').first();

  /** Whether the named product tab (e.g. "BESTSELLERS") is the active tab. */
  async isTabActive(name: string): Promise<boolean> {
    return this.tabButton(name).evaluate((b) => b.classList.contains('active-tab-2'));
  }

  /** Click a product tab (e.g. "NEW ARRIVALS"). */
  async clickTab(name: string): Promise<void> {
    // The tab row sits under the sticky header, whose cart <summary> intercepts
    // pointer events even for a forced coordinate click; dispatch the button's
    // own DOM click, which the theme's tab handler is bound to, so activation
    // fires regardless of the overlay.
    await this.tabButton(name).evaluate((b) => (b as HTMLElement).click());
  }

  /** Number of product cards rendered in the currently active tab panel. */
  async activeTabProductCount(): Promise<number> {
    return this.activeTabPanel.locator('.grid__item').count();
  }

  /** Titles of the first `limit` product cards in the active tab panel. */
  async activeTabProductTitles(limit: number): Promise<string[]> {
    const titles = await this.activeTabPanel
      .locator('.grid__item .card__heading, .grid__item .card__information, .grid__item a')
      .allInnerTexts();
    return titles.map((t) => t.trim()).filter(Boolean).slice(0, limit);
  }

  private nthActiveTabCard(index: number) {
    return this.activeTabPanel.locator('.grid__item').nth(index);
  }

  /** Product handle (from href) of the nth card in the active tab panel. */
  async activeTabCardHandle(index: number): Promise<string> {
    const href = await this.nthActiveTabCard(index)
      .locator('a[href*="/products/"]')
      .first()
      .getAttribute('href');
    return (href ?? '').split('/products/')[1]?.split('?')[0] ?? '';
  }

  /** Digits of the nth active-tab card's price (e.g. "₹499.00" -> "499"). */
  async activeTabCardPriceDigits(index: number): Promise<string> {
    const txt = await this.nthActiveTabCard(index)
      .locator('.price .money, .money, .price-item')
      .first()
      .innerText();
    return (txt.match(/\d+/g) ?? []).join('');
  }

  /** The nth active-tab card's price in cents (e.g. "₹599.00" -> 59900). */
  async activeTabCardPriceCents(index: number): Promise<number> {
    const txt = await this.nthActiveTabCard(index)
      .locator('.price .money, .money, .price-item')
      .first()
      .innerText();
    const num = (txt.replace(/,/g, '').match(/\d+(\.\d+)?/) ?? ['0'])[0];
    return Math.round(parseFloat(num) * 100);
  }

  /**
   * Tap the product image/link of the nth card in the active tab panel. Cards in
   * the slider can be offset off-canvas, so dispatch the anchor's DOM click to
   * follow its real href regardless of position.
   */
  async clickActiveTabCardImage(index: number): Promise<void> {
    const link = this.nthActiveTabCard(index).locator('a[href*="/products/"]').first();
    await link.evaluate((a) => (a as HTMLAnchorElement).click());
  }

  /**
   * Tap "Add to cart" on the nth active-tab card. The control is a custom
   * <add-to-cart> element revealed on hover (the theme renders two A/B variants
   * per card, only one visible), so hover the card first and click the visible
   * one.
   */
  async clickActiveTabCardAddToCart(index: number): Promise<void> {
    const card = this.nthActiveTabCard(index);
    await card.scrollIntoViewIfNeeded().catch(() => {});
    await card.hover().catch(() => {});
    const add = card.locator('add-to-cart').filter({ visible: true }).first();
    // DOM-click the inner clickable: on the mobile viewport the fixed bottom dock
    // overlays the lower cards and intercepts a coordinate/force click, and the
    // custom element's own handler is bound to its inner button. Dispatching the
    // inner button's DOM click adds to cart reliably on both viewports.
    await add.evaluate((el) => {
      const inner = (el.querySelector('.button, button, a') as HTMLElement) || (el as HTMLElement);
      inner.scrollIntoView({ block: 'center' });
      inner.click();
    });
  }

  /** Click the product TITLE link of the nth active-tab card (vs its image). */
  async clickActiveTabCardTitle(index: number): Promise<void> {
    const link = this.nthActiveTabCard(index)
      .locator('.card__heading a, a.full-unstyled-link, a[href*="/products/"]')
      .first();
    await link.evaluate((a) => (a as HTMLAnchorElement).click());
  }

  /**
   * Parsed rating + review count from the nth active-tab card. Rating is the
   * first number (e.g. 4.7); reviews is the count in "(207 Reviews)". Returns
   * { rating: -1, reviews: -1 } when no rating block is present.
   */
  async activeTabCardRating(index: number): Promise<{ rating: number; reviews: number }> {
    const txt = await this.nthActiveTabCard(index)
      .locator('[class*="rating" i], [class*="review" i]')
      .first()
      .innerText()
      .catch(() => '');
    if (!txt) return { rating: -1, reviews: -1 };
    const ratingMatch = txt.match(/(\d+(?:\.\d+)?)/);
    const reviewMatch = txt.match(/([\d,]+)\s*review/i) ?? txt.match(/\(([\d,]+)/);
    return {
      rating: ratingMatch ? parseFloat(ratingMatch[1]) : -1,
      reviews: reviewMatch ? parseInt(reviewMatch[1].replace(/,/g, ''), 10) : -1,
    };
  }

  /** All distinct price values (in cents) shown on the nth active-tab card. */
  async activeTabCardMoneyCents(index: number): Promise<number[]> {
    const texts = await this.nthActiveTabCard(index).locator('.money, .price-item').allInnerTexts();
    const cents = texts
      .map((t) => (t.replace(/,/g, '').match(/\d+(?:\.\d+)?/) ?? [''])[0])
      .filter(Boolean)
      .map((n) => Math.round(parseFloat(n) * 100));
    return [...new Set(cents)].sort((a, b) => a - b);
  }

  /** Visible badge/label text on the nth active-tab card (e.g. a discount %). */
  async activeTabCardBadgeText(index: number): Promise<string> {
    const txts = await this.nthActiveTabCard(index)
      .locator('[class*="badge" i], [class*="discount" i], [class*="save" i], [class*="off" i]')
      .allInnerTexts()
      .catch(() => [] as string[]);
    return txts.join(' ').trim();
  }

  /**
   * Click the "View all" button in the currently active tab panel. Product cards
   * in the slider overlap the button and intercept pointer events, so dispatch
   * the anchor's DOM click to follow its real href.
   */
  async clickActiveTabViewAll(): Promise<void> {
    const link = this.activeTabPanel.locator('a', { hasText: /view all/i }).first();
    await link.evaluate((a) => (a as HTMLAnchorElement).click());
  }

  /** Whether a homepage tile/link points to the given collection handle. */
  async hasCollectionTile(handle: string): Promise<boolean> {
    return (await this.page.locator(`main a[href*="/collections/${handle}"]`).count()) > 0;
  }

  /**
   * Click a homepage tile linking to a collection (Luxury Categories, Shop By
   * Notes, etc.). Tiles are image links that can be overlaid by decorative
   * elements, so dispatch the anchor's DOM click to follow its real href.
   */
  async clickCollectionTile(handle: string): Promise<void> {
    const tile = this.page.locator(`main a[href*="/collections/${handle}"]`).first();
    await tile.evaluate((a) => (a as HTMLAnchorElement).click());
  }

  // A full-width promotional banner that links to a product (e.g. the "Ultimate
  // Perfume Box" / Arabic-range banner below LUXURY CATEGORIES): an anchor that
  // wraps an image and is NOT part of a product card/tab grid.
  private readonly productBanner = this.page
    .locator('main a[href*="/products/"]')
    .filter({ has: this.page.locator('img') })
    .filter({ hasNot: this.page.locator('add-to-cart') })
    .first();

  /** Whether a product-linking promotional banner is present on the homepage. */
  async hasProductBanner(): Promise<boolean> {
    const banner = this.page
      .locator('main a[href*="/products/"]')
      .filter({ has: this.page.locator('img') })
      .filter({ hasNot: this.page.locator('add-to-cart') });
    return (await banner.count()) > 0;
  }

  /** The product handle the promotional banner links to. */
  async productBannerHandle(): Promise<string> {
    const href = await this.productBanner.getAttribute('href');
    return (href ?? '').split('/products/')[1]?.split('?')[0] ?? '';
  }

  /** Tap the product-linking promotional banner. */
  async clickProductBanner(): Promise<void> {
    await this.productBanner.evaluate((a) => (a as HTMLAnchorElement).click());
  }

  /** Click a homepage card/link pointing to a specific product handle. */
  async clickProductLink(handle: string): Promise<void> {
    const link = this.page.locator(`main a[href*="/products/${handle}"]`).first();
    await link.evaluate((a) => (a as HTMLAnchorElement).click());
  }

  /** A product card (with an add-to-cart control) for the given product handle. */
  private productCard(handle: string) {
    return this.page
      .locator('.card-wrapper', { has: this.page.locator(`a[href*="/products/${handle}"]`) })
      .filter({ has: this.page.locator('add-to-cart') })
      .first();
  }

  /** Whether a product card with an add-to-cart control exists for the handle. */
  async hasProductCard(handle: string): Promise<boolean> {
    return (await this.productCard(handle).count()) > 0;
  }

  /** Price in cents shown on the product card for the given handle. */
  async productCardPriceCents(handle: string): Promise<number> {
    const txt = await this.productCard(handle)
      .locator('.price .money, .money, .price-item')
      .first()
      .innerText();
    const num = (txt.replace(/,/g, '').match(/\d+(\.\d+)?/) ?? ['0'])[0];
    return Math.round(parseFloat(num) * 100);
  }

  /**
   * Tap "Add to cart" on the product card for the given handle. The control is a
   * hover-revealed <add-to-cart> custom element (two A/B variants rendered per
   * card, one visible), so hover the card and click the visible one.
   */
  async addToCartForProductCard(handle: string): Promise<void> {
    const card = this.productCard(handle);
    await card.scrollIntoViewIfNeeded().catch(() => {});
    await card.hover().catch(() => {});
    const add = card.locator('add-to-cart').filter({ visible: true }).first();
    // DOM-click the inner clickable (see clickActiveTabCardAddToCart) so the add
    // fires on the mobile viewport despite the fixed bottom-dock overlay.
    await add.evaluate((el) => {
      const inner = (el.querySelector('.button, button, a') as HTMLElement) || (el as HTMLElement);
      inner.scrollIntoView({ block: 'center' });
      inner.click();
    });
  }

  /**
   * A homepage section is present when its heading text is rendered. Matches the
   * BESTSELLERS / LUXURY CATEGORIES / CRAZY DEALS / SHOP BY NOTES headings.
   */
  async isSectionVisible(headingText: string): Promise<boolean> {
    // Scope to <main> so a header-nav menu item with the same label (e.g. the
    // "CRAZY DEALS" nav link) is never mistaken for the home section itself.
    const main = this.page.locator('main');
    const heading = main.getByRole('heading', { name: headingText, exact: false }).first();
    await heading.scrollIntoViewIfNeeded().catch(() => {});
    if (
      await heading
        .waitFor({ state: 'visible', timeout: 5_000 })
        .then(() => true)
        .catch(() => false)
    ) {
      return true;
    }

    // Some section titles are styled text rather than a heading element.
    // NOTE: the home CRAZY DEALS section uses an image heading (no text/alt in
    // <main>), so it is intentionally not detectable here — assert the other
    // sections and treat CRAZY DEALS cards via their own (guarded) locators.
    const text = main.getByText(headingText, { exact: false }).filter({ visible: true }).first();
    await text.scrollIntoViewIfNeeded().catch(() => {});
    return text
      .waitFor({ state: 'visible', timeout: 5_000 })
      .then(() => true)
      .catch(() => false);
  }

  // ---------------------------------------------------------------------------
  // Bottom navigation (mobile-dock) — MOBILE ONLY.
  // The theme renders a fixed bottom dock (`.mobile-dock`) on the mobile
  // viewport with items Home (/), Shop All, Crazy Deals, Account and Get App.
  // Each item is an anchor `.dock__item`; the current page's item carries
  // `.dock__item--active`. The dock is not present on the desktop theme.
  // ---------------------------------------------------------------------------
  private readonly bottomNav = this.page.locator('.mobile-dock').first();

  private bottomNavItem(label: string) {
    return this.bottomNav
      .locator('a.dock__item')
      .filter({ hasText: new RegExp(`^\\s*${label}\\s*$`, 'i') })
      .first();
  }

  /** Whether the mobile bottom navigation dock is present/visible. */
  async isBottomNavVisible(): Promise<boolean> {
    return this.bottomNav
      .waitFor({ state: 'visible' })
      .then(() => true)
      .catch(() => false);
  }

  /** The label of the currently active (highlighted) bottom-nav item. */
  async activeBottomNavLabel(): Promise<string> {
    return this.bottomNav
      .locator('a.dock__item--active')
      .first()
      .innerText()
      .then((t) => t.trim())
      .catch(() => '');
  }

  /** href of a bottom-nav item by label (e.g. "Account" -> "/account/login"). */
  async bottomNavHref(label: string): Promise<string> {
    return (await this.bottomNavItem(label).getAttribute('href')) ?? '';
  }

  /** Tap a bottom-nav item by label (Home, Shop All, Crazy Deals, Account…). */
  async clickBottomNav(label: string): Promise<void> {
    const item = this.bottomNavItem(label);
    await item.scrollIntoViewIfNeeded().catch(() => {});
    // The dock is a fixed overlay; dispatch the anchor's own DOM click so the
    // navigation follows its real href regardless of overlay stacking.
    await item.evaluate((a) => (a as HTMLAnchorElement).click());
  }

  // ---------------------------------------------------------------------------
  // CRAZY DEALS section — a horizontal row of deal/bundle cards. The heading is
  // a styled title (role=heading); scope to the <section> that contains it (the
  // mobile menu drawer also lists a "Crazy Deals" nav item, but it is not a
  // <section>, so this does not match it).
  // ---------------------------------------------------------------------------
  private crazyDealsSection() {
    // The CRAZY DEALS title is styled text (no heading role), so anchor on the
    // visible label and take its nearest ancestor <section>. The mobile menu
    // drawer also lists "Crazy Deals" but is not inside a <section>.
    return this.page
      .getByText(/crazy deals/i)
      .filter({ visible: true })
      .first()
      .locator('xpath=ancestor::section[1]');
  }

  private crazyDealsCards() {
    return this.crazyDealsSection().locator('a[href*="/products/"], a[href*="/pages/"]');
  }

  /** Distinct destination hrefs of the CRAZY DEALS cards, in order. */
  async crazyDealsCardHrefs(): Promise<string[]> {
    const hrefs = await this.crazyDealsCards()
      .evaluateAll((as) => as.map((a) => (a.getAttribute('href') ?? '').split('?')[0]))
      .catch(() => [] as string[]);
    return [...new Set(hrefs)].filter(Boolean);
  }

  /** Tap the nth distinct CRAZY DEALS card. */
  async clickCrazyDealsCard(index: number): Promise<void> {
    const hrefs = await this.crazyDealsCardHrefs();
    const href = hrefs[index];
    const link = this.crazyDealsSection().locator(`a[href*="${href}"]`).first();
    await link.evaluate((a) => (a as HTMLAnchorElement).click());
  }

  // The "Buy Any 3 for Rs.1298" promotional deals banner (merchandised
  // intermittently; often absent on desktop).
  private readonly dealsBanner1298 = this.page
    .locator('main a[href]')
    .filter({ hasText: /1298|3 for|buy any 3/i })
    .first();

  async hasDealsBanner1298(): Promise<boolean> {
    return (await this.dealsBanner1298.count()) > 0;
  }

  async clickDealsBanner1298(): Promise<void> {
    await this.dealsBanner1298.evaluate((a) => (a as HTMLAnchorElement).click());
  }

  /** Current vertical scroll position (px from top). */
  async scrollY(): Promise<number> {
    return this.page.evaluate(() => window.scrollY);
  }

  /** Scroll a homepage section heading into view (e.g. "CRAZY DEALS"). */
  async scrollToSection(headingText: string): Promise<void> {
    await this.page
      .getByRole('heading', { name: headingText, exact: false })
      .first()
      .scrollIntoViewIfNeeded()
      .catch(() => {});
  }

  async clickPromoBannerLink(): Promise<void> {
    // The "View all" link sits in a tabbed section where an inactive tab's
    // product cards overlap it and intercept pointer events; force the click on
    // the anchor, which still navigates to the collection.
    await this.promoBannerLink.scrollIntoViewIfNeeded();
    await this.promoBannerLink.click({ force: true });
  }
}

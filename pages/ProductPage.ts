import { Page } from '@playwright/test';
import { BasePage } from './BasePage';

/**
 * Product detail page (PDP).
 *
 * ADAPTED for the Bellavita Organic "BVO/main" theme. Everything is scoped to
 * `.product` (the main product grid) to avoid matching the "you may also like"
 * recommendation cards further down the page, which carry their own prices and
 * add-to-cart buttons.
 *
 * The store uses two price templates: fragrance PDPs render the price as
 * `.pdp-price-sale .money`, while standard PDPs use Dawn's
 * `.price-item--sale/regular .money`. `priceText()` matches whichever is
 * present. The add-to-cart button is Dawn's `button[name="add"]`, and clicking
 * it opens the <details>-based mini-cart drawer.
 *
 * Note: the primary product (white-oud-unisex-perfume) has a single variant, so
 * there are no variant swatches to switch between — the variant-switching test
 * has been removed from tests/pdp.spec.ts and the swatch selectors are omitted
 * here.
 */
export class ProductPage extends BasePage {
  private readonly main = this.page.locator('.product').first();
  private readonly productTitle = this.main.locator('.product__title').first();
  private readonly price = this.main
    .locator('.pdp-price-sale .money, .price-item--sale .money, .price-item--regular .money')
    .first();
  private readonly quantityInput = this.main.locator('.quantity__input').first();
  private readonly quantityIncreaseButton = this.main.locator('button[name="plus"]').first();
  private readonly quantityDecreaseButton = this.main.locator('button[name="minus"]').first();
  private readonly addToCartButton = this.main.locator('button[name="add"]').first();
  private readonly cartDrawerOpen = this.page.locator('cart-drawer details.cart-drawer-container[open]');
  private readonly miniCartItem = this.page.locator('#mini-cart .product-container').first();

  constructor(page: Page) {
    super(page);
  }

  async openByHandle(handle: string): Promise<void> {
    await this.goto(`/products/${handle}`);
  }

  async titleText(): Promise<string> {
    return (await this.productTitle.textContent())?.trim() ?? '';
  }

  /** Whether the PDP exposes an add-to-cart control. */
  async hasAddToCart(): Promise<boolean> {
    return (await this.addToCartButton.count()) > 0;
  }

  async priceText(): Promise<string> {
    return (await this.price.textContent())?.trim() ?? '';
  }

  async quantityValue(): Promise<string> {
    return this.quantityInput.inputValue();
  }

  async quantityMax(): Promise<string | null> {
    return this.quantityInput.getAttribute('max');
  }

  async increaseQuantity(): Promise<void> {
    await this.quantityIncreaseButton.click();
  }

  async decreaseQuantity(): Promise<void> {
    await this.quantityDecreaseButton.click();
  }

  private static toCents(txt: string): number {
    const n = (txt.replace(/,/g, '').match(/\d+(?:\.\d+)?/) ?? ['0'])[0];
    return Math.round(parseFloat(n) * 100);
  }

  // --- Breadcrumb -----------------------------------------------------------
  private readonly breadcrumb = this.page.locator('[class*="breadcrumb" i]').first();

  async breadcrumbText(): Promise<string> {
    return (await this.breadcrumb.innerText().catch(() => '')).replace(/\s+/g, ' ').trim();
  }

  async clickBreadcrumb(name: string): Promise<void> {
    await this.breadcrumb
      .locator('a')
      .filter({ hasText: new RegExp(`^\\s*${name}\\s*$`, 'i') })
      .first()
      .evaluate((a) => (a as HTMLAnchorElement).click());
  }

  // --- Image gallery (mobile slider: .product__media-list + .pdp-arrow-btn) --
  private readonly mediaList = this.page.locator('.product__media-list').first();
  private readonly galleryNext = this.page.locator('.pdp-arrow-btn--next, .pdp-arrow-btn[aria-label="Slide right"]').first();
  private readonly galleryPrev = this.page.locator('.pdp-arrow-btn--prev, .pdp-arrow-btn[aria-label="Slide left"]').first();
  private readonly thumbnails = this.page.locator('.thumbnail-list__item, .thumbnail-slider button, [class*="thumbnail" i] button');

  async galleryMediaCount(): Promise<number> {
    return this.mediaList.locator(':scope > li, :scope > .product__media-item').count();
  }

  async galleryArrowCount(): Promise<number> {
    return this.page.locator('.pdp-arrow-btn').count();
  }

  /** Index of the media currently scrolled to the gallery viewport's left. */
  async activeMediaIndex(): Promise<number> {
    return this.mediaList
      .evaluate((ml) => {
        const r = ml.getBoundingClientRect();
        const items = [...ml.children];
        return items.findIndex((li) => {
          const b = li.getBoundingClientRect();
          return b.left >= r.left - 5 && b.left < r.left + r.width / 2;
        });
      })
      .catch(() => -1);
  }

  async clickGalleryNext(): Promise<void> {
    await this.galleryNext.click({ force: true });
  }

  async clickGalleryPrev(): Promise<void> {
    await this.galleryPrev.click({ force: true });
  }

  async isGalleryPrevDisabled(): Promise<boolean> {
    return this.galleryPrev
      .evaluate((b) => (b as HTMLButtonElement).disabled || b.getAttribute('aria-disabled') === 'true')
      .catch(() => false);
  }

  async thumbnailCount(): Promise<number> {
    return this.thumbnails.count();
  }

  async clickThumbnail(index: number): Promise<void> {
    await this.thumbnails.nth(index).click({ force: true });
  }

  async activeThumbnailIndex(): Promise<number> {
    return this.thumbnails
      .evaluateAll((ts) =>
        ts.findIndex((t) => /active|current/.test(t.className) || t.getAttribute('aria-current') === 'true')
      )
      .catch(() => -1);
  }

  /**
   * Open the full-screen media viewer. The gallery uses Dawn's <product-modal>,
   * triggered by the per-media `.product__media-toggle` opener button (not a tap
   * on the <img> itself).
   */
  async openFullscreen(): Promise<void> {
    const opener = this.mediaList
      .locator('.product__modal-opener button, button.product__media-toggle, [aria-haspopup="dialog"]')
      .filter({ visible: true })
      .first();
    if (await opener.count()) {
      await opener.click({ force: true }).catch(() => {});
      return;
    }
    await this.mediaList.locator('img').filter({ visible: true }).first().click({ force: true }).catch(() => {});
  }

  /** Whether the full-screen <product-modal> viewer is open. */
  async isFullscreenOpen(): Promise<boolean> {
    return this.page
      .locator('product-modal[open], .product-media-modal[open], .product-media-modal.is-open')
      .first()
      .waitFor({ state: 'attached', timeout: 6_000 })
      .then(() => true)
      .catch(() => false);
  }

  async closeFullscreen(): Promise<void> {
    await this.page
      .locator('.product-media-modal__toggle, product-modal button[aria-label*="close" i], .product-media-modal button[class*="close" i]')
      .filter({ visible: true })
      .first()
      .click({ force: true })
      .catch(() => {});
    await this.page.keyboard.press('Escape').catch(() => {});
  }

  /** Discount percentage shown as a gallery badge (e.g. "29% OFF" -> 29). */
  async galleryBadgePercent(): Promise<number> {
    const txt = await this.main
      .locator('.badge--onsale, .card__badge--onsale, [class*="onsale" i]')
      .filter({ hasText: /%/ })
      .first()
      .innerText()
      .catch(() => '');
    const m = txt.match(/(\d+)\s*%/);
    return m ? parseInt(m[1], 10) : -1;
  }

  // --- Price block ----------------------------------------------------------
  /** Distinct price values (cents) in the price block, ascending [sale, MRP]. */
  async priceBlockMoniesCents(): Promise<number[]> {
    const texts = await this.main
      .locator('.pdp-price-sale .money, .price-item--sale .money, .price-item--regular .money, .price-item .money')
      .allInnerTexts()
      .catch(() => [] as string[]);
    const cents = texts.map((t) => ProductPage.toCents(t)).filter((n) => n > 0);
    return [...new Set(cents)].sort((a, b) => a - b);
  }

  async priceCents(): Promise<number> {
    const m = await this.priceBlockMoniesCents();
    return m[0] ?? 0;
  }

  async mrpCents(): Promise<number> {
    const m = await this.priceBlockMoniesCents();
    return m.length > 1 ? m[m.length - 1] : (m[0] ?? 0);
  }

  /** Discount percentage printed in the price block (e.g. "38% OFF" -> 38). */
  async priceBlockDiscountPercent(): Promise<number> {
    const txt = await this.main.innerText().catch(() => '');
    const m = txt.match(/(\d{1,2})\s*%\s*off/i);
    return m ? parseInt(m[1], 10) : -1;
  }

  // --- Quantity -------------------------------------------------------------
  async isQuantityMinusDisabled(): Promise<boolean> {
    return this.quantityDecreaseButton
      .evaluate((b) => (b as HTMLButtonElement).disabled || b.getAttribute('aria-disabled') === 'true')
      .catch(() => false);
  }

  // --- Rating / reviews -----------------------------------------------------
  /** Review count shown near the title (e.g. "4.7 207 reviews" -> 207). */
  async titleReviewCount(): Promise<number> {
    const txt = await this.main
      .locator('[class*="rating" i], [class*="review" i], .jdgm-prev-badge')
      .first()
      .innerText()
      .catch(() => '');
    const m = txt.match(/(\d[\d,]*)\s*review/i) ?? txt.match(/\((\d[\d,]*)\)/);
    return m ? parseInt(m[1].replace(/,/g, ''), 10) : -1;
  }

  /** Rating value shown near the title (e.g. "4.7" -> 4.7). */
  async titleRating(): Promise<number> {
    const txt = await this.main
      .locator('[class*="rating" i], [class*="review" i]')
      .first()
      .innerText()
      .catch(() => '');
    const m = txt.match(/(\d(?:\.\d)?)/);
    return m ? parseFloat(m[1]) : -1;
  }

  /** Tap the review-count link near the title (scrolls to the reviews section). */
  async clickReviewCountLink(): Promise<void> {
    await this.main
      .locator('a[href*="#review" i], a[href*="judgeme" i], [class*="rating" i] a, [class*="review" i] a')
      .first()
      .click({ force: true })
      .catch(() => {});
  }

  // --- Price breakup popup (prepaid bar -> .frag-offer-sheet) ----------------
  private readonly prepaidBar = this.page.locator('.pdp-best-offer-banner, [class*="best-offer" i]').first();
  private readonly offerSheet = this.page.locator('.frag-offer-sheet').first();
  private readonly offerSheetOpen = this.page.locator('.frag-offer-sheet--open').first();

  /** Whether a prepaid bar (price-breakup trigger) is present. */
  async hasPrepaidBar(): Promise<boolean> {
    return (await this.prepaidBar.count()) > 0;
  }

  async openPriceBreakup(): Promise<void> {
    await this.prepaidBar.scrollIntoViewIfNeeded().catch(() => {});
    await this.prepaidBar.click({ force: true }).catch(() => {});
    await this.offerSheetOpen.waitFor({ state: 'visible', timeout: 8_000 }).catch(() => {});
  }

  async isPriceBreakupOpen(): Promise<boolean> {
    return this.offerSheetOpen
      .waitFor({ state: 'visible', timeout: 6_000 })
      .then(() => true)
      .catch(() => false);
  }

  async closePriceBreakup(): Promise<void> {
    await this.offerSheet
      .locator('button[aria-label*="close" i], [class*="close" i], .frag-offer-sheet__close')
      .filter({ visible: true })
      .first()
      .click({ force: true })
      .catch(() => {});
    await this.page.keyboard.press('Escape').catch(() => {});
  }

  /** Full popup text (whitespace-collapsed). */
  async breakupText(): Promise<string> {
    return (await this.offerSheet.innerText().catch(() => '')).replace(/\s+/g, ' ').trim();
  }

  private async breakupCents(re: RegExp): Promise<number> {
    const m = (await this.breakupText()).match(re);
    return m ? ProductPage.toCents(m[1]) : -1;
  }

  async breakupFinalCents(): Promise<number> {
    return this.breakupCents(/final price[^₹]*₹\s*([\d.,]+)/i);
  }
  async breakupMrpCents(): Promise<number> {
    return this.breakupCents(/mrp[^₹]*₹\s*([\d.,]+)/i);
  }
  async breakupProductDiscountCents(): Promise<number> {
    return this.breakupCents(/product discount[^₹]*₹\s*([\d.,]+)/i);
  }
  async breakupPrepaidDiscountCents(): Promise<number> {
    return this.breakupCents(/prepaid discount[^₹]*₹\s*([\d.,]+)/i);
  }
  async breakupBellaCashCents(): Promise<number> {
    return this.breakupCents(/₹\s*([\d.,]+)\s*bella\s*cash/i);
  }
  async breakupProductDiscountPercent(): Promise<number> {
    const m = (await this.breakupText()).match(/(\d{1,2})\s*%\s*product discount/i);
    return m ? parseInt(m[1], 10) : -1;
  }
  /** Whether the popup shows shipping as free. */
  async breakupShippingIsFree(): Promise<boolean> {
    return /shipping[^₹a-z]*free/i.test(await this.breakupText());
  }

  /** Tap "Add to Cart" inside the price-breakup popup (DOM-dispatch; verify via /cart.js). */
  async addToCartFromPopup(): Promise<void> {
    const before = await this.page
      .evaluate(async () => (await (await fetch('/cart.js')).json()).item_count as number)
      .catch(() => 0);
    await this.offerSheet
      .locator('button, [class*="atc" i]')
      .filter({ hasText: /add to cart/i })
      .first()
      .evaluate((b) => (b as HTMLElement).click())
      .catch(() => {});
    await this.page
      .waitForFunction(async (b) => (await (await fetch('/cart.js')).json()).item_count > b, before, { timeout: 20_000 })
      .catch(() => {});
  }

  // --- Colour variant selector ----------------------------------------------
  private readonly colourSwatches = this.page.locator('.color__swatch');
  private readonly shadeSelect = this.page.locator('select.new-select, .product-form__input select').first();

  async colourSwatchCount(): Promise<number> {
    return this.colourSwatches.count();
  }

  /** The currently-selected shade LABEL (the selected option's text). */
  async shadeValue(): Promise<string> {
    return this.shadeSelect
      .evaluate((s) => {
        const sel = s as HTMLSelectElement;
        return (sel.selectedOptions?.[0]?.text ?? sel.value ?? '').trim();
      })
      .catch(() => '');
  }

  async selectColourSwatch(index: number): Promise<void> {
    await this.colourSwatches.nth(index).scrollIntoViewIfNeeded().catch(() => {});
    await this.colourSwatches.nth(index).click({ force: true }).catch(() => {});
    await this.page.waitForTimeout(800);
  }

  /** Select a shade by matching its dropdown option text; selects by value. */
  async selectShadeByText(name: RegExp | string): Promise<void> {
    const re = typeof name === 'string' ? new RegExp(name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i') : name;
    const opts = await this.shadeSelect
      .locator('option')
      .evaluateAll((os) => os.map((o) => ({ value: (o as HTMLOptionElement).value, text: o.textContent?.trim() ?? '' })))
      .catch(() => [] as Array<{ value: string; text: string }>);
    const match = opts.find((o) => re.test(o.text));
    if (match) {
      await this.shadeSelect.selectOption(match.value).catch(() => {});
      await this.shadeSelect.dispatchEvent('change').catch(() => {});
    }
    await this.page.waitForTimeout(800);
  }

  // --- Pack variant selector (.new-variant-design tiles) --------------------
  private readonly packTiles = this.page.locator('.new-variant-design, label.new-variant-design');
  private readonly packInputs = this.page.locator('input.new-variant-input');

  async packTileCount(): Promise<number> {
    return this.packTiles.count();
  }

  async packTileText(index: number): Promise<string> {
    return (await this.packTiles.nth(index).innerText().catch(() => '')).replace(/\s+/g, ' ').trim();
  }

  /** Distinct money values (cents) printed on the nth pack tile, ascending. */
  async packTileMoniesCents(index: number): Promise<number[]> {
    const txt = await this.packTileText(index);
    const cents = (txt.match(/₹\s*([\d,]+(?:\.\d+)?)/g) ?? []).map((s) => ProductPage.toCents(s));
    return [...new Set(cents.filter((n) => n > 0))].sort((a, b) => a - b);
  }

  async selectPackTile(index: number): Promise<void> {
    await this.packTiles.nth(index).scrollIntoViewIfNeeded().catch(() => {});
    await this.packTiles.nth(index).click({ force: true }).catch(() => {});
    await this.page.waitForTimeout(800);
  }

  /** Index of the currently-selected pack tile (checked radio). */
  async activePackTileIndex(): Promise<number> {
    return this.packInputs.evaluateAll((ins) => ins.findIndex((i) => (i as HTMLInputElement).checked)).catch(() => -1);
  }

  // --- Content accordions (.frag-col-item <details>) ------------------------
  // Scope to VISIBLE items — the theme renders duplicate (mobile/desktop) copies.
  private readonly accordions = this.page
    .locator('.product details.frag-col-item, .product .frag-col-item')
    .filter({ visible: true });

  async accordionCount(): Promise<number> {
    return this.accordions.count();
  }

  async isAccordionOpen(index: number): Promise<boolean> {
    return this.accordions
      .nth(index)
      .evaluate((d) => (d as HTMLDetailsElement).open || /open|active/.test(d.className))
      .catch(() => false);
  }

  async toggleAccordion(index: number): Promise<void> {
    await this.accordions.nth(index).locator('summary').first().click({ force: true }).catch(() => {});
    await this.page.waitForTimeout(500);
  }

  private accordionByText(name: string | RegExp) {
    const re = typeof name === 'string' ? new RegExp(name, 'i') : name;
    return this.page
      .locator('.product details.frag-col-item, .product .frag-col-item')
      .filter({ has: this.page.locator('summary').filter({ hasText: re }) })
      .filter({ visible: true })
      .first();
  }

  async isAccordionOpenByText(name: string | RegExp): Promise<boolean> {
    return this.accordionByText(name)
      .evaluate((d) => (d as HTMLDetailsElement).open || /open|active/.test(d.className))
      .catch(() => false);
  }

  async toggleAccordionByText(name: string | RegExp): Promise<void> {
    await this.accordionByText(name).locator('summary').first().click({ force: true }).catch(() => {});
    await this.page.waitForTimeout(500);
  }

  // --- Best Selling Combos (.bsc-card) --------------------------------------
  private readonly comboCards = this.page.locator('.bsc-card');

  async comboCardCount(): Promise<number> {
    return this.comboCards.count();
  }

  /** All money values (cents) printed on the nth combo card. */
  async comboMoniesCents(index: number): Promise<number[]> {
    const txt = (await this.comboCards.nth(index).innerText().catch(() => '')).replace(/\s+/g, ' ');
    return (txt.match(/₹\s*([\d,]+(?:\.\d+)?)/g) ?? []).map((s) => ProductPage.toCents(s)).filter((n) => n > 0);
  }

  /** Tap ADD TO CART on the nth combo card. */
  async addCombo(index: number): Promise<void> {
    const before = await this.page
      .evaluate(async () => (await (await fetch('/cart.js')).json()).item_count as number)
      .catch(() => 0);
    const add = this.comboCards.nth(index).locator('.bsc-card__atc-btn, button, add-to-cart').filter({ visible: true }).first();
    await add.evaluate((el) => {
      const inner = (el.querySelector('.button, button, a') as HTMLElement) || (el as HTMLElement);
      inner.click();
    }).catch(() => {});
    await this.page
      .waitForFunction(async (b) => (await (await fetch('/cart.js')).json()).item_count > b, before, { timeout: 20_000 })
      .catch(() => {});
  }

  /** Visible text of the nth combo card (upper-cased, whitespace-collapsed). */
  async comboText(index: number): Promise<string> {
    return (await this.comboCards.nth(index).innerText().catch(() => ''))
      .replace(/\s+/g, ' ')
      .toUpperCase();
  }

  /** Product handles linked from the nth combo card's constituent rows. */
  async comboConstituentHandles(index: number): Promise<string[]> {
    const hrefs = await this.comboCards
      .nth(index)
      .locator('a[href*="/products/"]')
      .evaluateAll((els) =>
        els.map((a) => (a as HTMLAnchorElement).getAttribute('href') || ''),
      )
      .catch(() => [] as string[]);
    const handles = hrefs
      .map((h) => (h.match(/\/products\/([^/?#]+)/) || [])[1])
      .filter((h): h is string => Boolean(h));
    return [...new Set(handles)];
  }

  /** Tap the nth constituent row of a combo card; returns whether navigation occurred. */
  async tapComboConstituent(cardIndex: number, rowIndex: number): Promise<boolean> {
    const link = this.comboCards.nth(cardIndex).locator('a[href*="/products/"]').nth(rowIndex);
    if ((await link.count()) === 0) return false;
    await link.scrollIntoViewIfNeeded().catch(() => {});
    await link.click({ force: true }).catch(() => {});
    await this.page.waitForLoadState('domcontentloaded').catch(() => {});
    return true;
  }

  // --- You May Also Like (product-recommendations) --------------------------
  private readonly recoContainer = this.page.locator('product-recommendations, [class*="recommend" i]').first();

  /** Scroll the recommendations into view so a lazy section renders its cards. */
  private async ensureReco(): Promise<void> {
    await this.recoContainer.scrollIntoViewIfNeeded().catch(() => {});
    await this.recoContainer.locator('a[href*="/products/"]').first().waitFor({ state: 'attached', timeout: 10_000 }).catch(() => {});
  }

  async recoHandles(): Promise<string[]> {
    await this.ensureReco();
    const hrefs = await this.recoContainer
      .locator('a[href*="/products/"]')
      .evaluateAll((as) => (as as HTMLAnchorElement[]).map((a) => a.getAttribute('href') ?? ''))
      .catch(() => [] as string[]);
    return [...new Set(hrefs.map((h) => h.split('/products/')[1]?.split('?')[0] ?? '').filter(Boolean))];
  }

  async clickRecoImage(index: number): Promise<void> {
    await this.ensureReco();
    await this.recoContainer
      .locator('a[href*="/products/"]')
      .nth(index)
      .evaluate((a) => (a as HTMLAnchorElement).click())
      .catch(() => {});
  }

  async addReco(index: number): Promise<void> {
    await this.ensureReco();
    const before = await this.page
      .evaluate(async () => (await (await fetch('/cart.js')).json()).item_count as number)
      .catch(() => 0);
    const card = this.recoContainer.locator('.card-wrapper, [class*="card" i]').nth(index);
    const add = card.locator('add-to-cart, button[name="add"]').filter({ visible: true }).first();
    await add
      .evaluate((el) => {
        const inner = (el.querySelector('.button, button, a') as HTMLElement) || (el as HTMLElement);
        inner.scrollIntoView({ block: 'center' });
        inner.click();
      })
      .catch(() => {});
    await this.page
      .waitForFunction(async (b) => (await (await fetch('/cart.js')).json()).item_count > b, before, { timeout: 20_000 })
      .catch(() => {});
  }

  // --- Shoppable video section (.shoppable-videos) --------------------------
  private readonly videoSection = this.page.locator('.shoppable-videos').first();
  private readonly videoTiles = this.page.locator('.shoppable-videos__tile');

  async videoTileCount(): Promise<number> {
    return this.videoTiles.count();
  }

  async scrollToVideos(): Promise<void> {
    await this.videoSection.scrollIntoViewIfNeeded().catch(() => {});
    await this.page.waitForTimeout(1_000);
  }

  async clickVideoTile(index: number): Promise<void> {
    await this.videoTiles.nth(index).click({ force: true }).catch(() => {});
    await this.page.waitForTimeout(1_500);
  }

  /** Whether the full-screen video player is open. */
  async isVideoPlayerOpen(): Promise<boolean> {
    return this.page
      .locator('.shoppable-videos__modal, [class*="shoppable" i][class*="modal" i], [class*="video" i][class*="player" i][class*="open" i]')
      .filter({ visible: true })
      .first()
      .waitFor({ state: 'visible', timeout: 6_000 })
      .then(() => true)
      .catch(() => false);
  }

  async closeVideoPlayer(): Promise<void> {
    await this.page
      .locator('.shoppable-videos__modal [class*="close" i], [class*="shoppable" i] button[aria-label*="close" i], [class*="video" i] button[class*="close" i]')
      .filter({ visible: true })
      .first()
      .click({ force: true })
      .catch(() => {});
    await this.page.keyboard.press('Escape').catch(() => {});
  }

  /** Whether the open video player shows a shoppable product card with an add control. */
  async videoPlayerHasProductCard(): Promise<boolean> {
    return (
      (await this.page
        .locator('.shoppable-videos__modal, [class*="shoppable" i][class*="modal" i]')
        .locator('a[href*="/products/"], add-to-cart, button[name="add"]')
        .filter({ visible: true })
        .count()) > 0
    );
  }

  // --- Write a review form (Judge.me) ---------------------------------------
  private readonly writeReviewLink = this.page.locator('.jdgm-write-rev-link').filter({ visible: true }).first();
  private readonly reviewForm = this.page.locator('.jdgm-form').first();

  async hasWriteReviewLink(): Promise<boolean> {
    return (await this.writeReviewLink.count()) > 0;
  }

  async openReviewForm(): Promise<void> {
    await this.writeReviewLink.scrollIntoViewIfNeeded().catch(() => {});
    await this.writeReviewLink.click({ force: true }).catch(() => {});
    await this.reviewForm.waitFor({ state: 'visible', timeout: 6_000 }).catch(() => {});
  }

  async isReviewFormOpen(): Promise<boolean> {
    return this.reviewForm
      .waitFor({ state: 'visible', timeout: 5_000 })
      .then(() => true)
      .catch(() => false);
  }

  // --- Reviews (Judge.me) ---------------------------------------------------
  private readonly reviewWidget = this.page.locator('.jdgm-rev-widg, #judgeme_product_reviews').first();

  async scrollToReviews(): Promise<void> {
    await this.reviewWidget.scrollIntoViewIfNeeded().catch(() => {});
    await this.reviewWidget.locator('.jdgm-histogram__row, .jdgm-rev').first().waitFor({ state: 'attached', timeout: 12_000 }).catch(() => {});
    await this.page.waitForTimeout(1_500);
  }

  async reviewAverage(): Promise<number> {
    const txt = await this.reviewWidget.locator('.jdgm-rev-widg__summary-average, [class*="average" i]').first().innerText().catch(() => '');
    const m = txt.match(/\d(?:\.\d+)?/);
    return m ? parseFloat(m[0]) : -1;
  }

  async reviewTotalCount(): Promise<number> {
    const txt = await this.reviewWidget.locator('.jdgm-rev-widg__summary-text, [class*="summary-text" i]').first().innerText().catch(() => '');
    const m = txt.match(/([\d,]+)\s*review/i);
    return m ? parseInt(m[1].replace(/,/g, ''), 10) : -1;
  }

  /** Histogram counts [5-star, 4-star, 3-star, 2-star, 1-star]. */
  async reviewHistogramCounts(): Promise<number[]> {
    const texts = await this.reviewWidget
      .locator('.jdgm-histogram__row .jdgm-histogram__frequency, .jdgm-histogram__row [class*="frequency" i]')
      .allInnerTexts()
      .catch(() => [] as string[]);
    return texts.map((t) => parseInt((t.match(/\d[\d,]*/) ?? ['0'])[0].replace(/,/g, ''), 10));
  }

  async reviewCardCount(): Promise<number> {
    return this.reviewWidget.locator('.jdgm-rev').count();
  }

  async hasLoadMore(): Promise<boolean> {
    return (await this.reviewWidget.locator('.jdgm-paginate__load-more, [class*="load-more" i]').filter({ visible: true }).count()) > 0;
  }

  async clickLoadMore(): Promise<void> {
    await this.reviewWidget.locator('.jdgm-paginate__load-more, [class*="load-more" i]').filter({ visible: true }).first().click({ force: true }).catch(() => {});
    await this.page.waitForTimeout(1_500);
  }

  async selectReviewSortIndex(index: number): Promise<void> {
    const sel = this.reviewWidget.locator('.jdgm-sort-dropdown, select').first();
    const values = await sel.locator('option').evaluateAll((os) => os.map((o) => (o as HTMLOptionElement).value)).catch(() => [] as string[]);
    if (values[index] !== undefined) {
      await sel.selectOption(values[index]).catch(() => {});
      await sel.dispatchEvent('change').catch(() => {});
      await this.page.waitForTimeout(1_500);
    }
  }

  async firstReviewText(): Promise<string> {
    return (await this.reviewWidget.locator('.jdgm-rev__body, .jdgm-rev').first().innerText().catch(() => '')).trim().slice(0, 80);
  }

  async reviewBodies(): Promise<string[]> {
    return (await this.reviewWidget.locator('.jdgm-rev__body').allInnerTexts().catch(() => [] as string[])).map((t) => t.trim());
  }

  /** Unique review ids (from data-review-id) of the loaded review cards. */
  async reviewIds(): Promise<string[]> {
    return this.reviewWidget
      .locator('.jdgm-rev')
      .evaluateAll((revs) =>
        revs
          .map((r) => r.getAttribute('data-review-id') || r.id || '')
          .filter(Boolean)
      )
      .catch(() => [] as string[]);
  }

  // --- Promotional banner ---------------------------------------------------
  private readonly promoBanner = this.main
    .locator('a[href*="/collections/"]')
    .filter({ hasText: /sale|offer|birthday|buy any|₹799|₹1399/i })
    .first();

  async hasPromoBanner(): Promise<boolean> {
    if ((await this.promoBanner.count()) > 0) return true;
    // Some banners are image links with no text; fall back to a sale-collection link.
    return (await this.main.locator('a[href*="/collections/"][href*="sale"]').count()) > 0;
  }

  async clickPromoBanner(): Promise<void> {
    const banner = (await this.promoBanner.count())
      ? this.promoBanner
      : this.main.locator('a[href*="/collections/"][href*="sale"]').first();
    await banner.evaluate((a) => (a as HTMLAnchorElement).click());
  }

  async addToCart(): Promise<void> {
    // The add-to-cart button initialises in a disabled "loading" state
    // (aria-disabled="true"), so wait until the theme enables it before
    // clicking. Once scrolled into view the button can sit under the sticky
    // header (whose cart <summary> intercepts pointer events), so force the
    // click — the button is confirmed enabled at that point, so this only
    // bypasses the overlap, and clicking once avoids adding a duplicate line.
    // `networkidle` is avoided deliberately: this store has continuous
    // background requests and never reaches it.
    // On the mobile PDP the main add button (`button[name="add"]` inside the
    // product form) is display:none, so a coordinate/force click fails. It is
    // still a real form-submit, so DOM-dispatching its click submits the add
    // (respecting the quantity selector). Wait for it to enable, dispatch the
    // click, then confirm via the authoritative /cart.js item count.
    const before = await this.page
      .evaluate(async () => (await (await fetch('/cart.js')).json()).item_count as number)
      .catch(() => 0);
    await this.page
      .waitForFunction(
        () => {
          const b = document.querySelector('.product button[name="add"], product-form button[name="add"]') as HTMLButtonElement | null;
          return !!b && b.getAttribute('aria-disabled') !== 'true' && !b.classList.contains('loading') && !b.disabled;
        },
        { timeout: 20_000 }
      )
      .catch(() => {});
    await this.main
      .locator('button[name="add"]')
      .first()
      .evaluate((b) => (b as HTMLElement).click())
      .catch(() => {});
    await this.page
      .waitForFunction(
        async (b) => (await (await fetch('/cart.js')).json()).item_count > b,
        before,
        { timeout: 20_000 }
      )
      .catch(() => {});
    // The add also opens the <details>-based mini-cart drawer.
    await this.cartDrawerOpen.waitFor({ state: 'attached', timeout: 8_000 }).catch(() => {});
  }
}

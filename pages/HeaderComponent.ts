import { Page } from '@playwright/test';
import { BasePage } from './BasePage';

/**
 * Site header.
 *
 * ADAPTED for the Bellavita Organic store (custom "BVO/main" theme, a Dawn
 * derivative). Unlike the GNC "Horizon" theme there is no <store-header> custom
 * element — the header is a plain <header class="header">. Search is powered by
 * the third-party Wizzy app (an always-visible desktop search box whose form
 * submits to /pages/custom-search), and the cart is a <details>-based drawer
 * (<cart-drawer><details class="cart-drawer-container"><summary> + a lazily
 * rendered <mini-cart id="mini-cart">).
 */
export class HeaderComponent extends BasePage {
  private readonly container = this.page.locator('header.header').first();
  private readonly logoLink = this.container.locator('a.header__heading-link').first();
  // The desktop Wizzy search box is always visible in the header (placeholder
  // "Search for"); typing + Enter submits to /pages/custom-search?q=...
  private readonly searchInput = this.page
    .locator('input[name="q"].wizzy-search-input[placeholder="Search for"]')
    .first();
  // The cart drawer is opened by toggling its <summary>; the drawer is "open"
  // when the <details> gains the `open` attribute (#mini-cart is always present
  // in the DOM, so its mere presence is not a reliable open signal).
  private readonly cartToggle = this.page.locator('cart-drawer details.cart-drawer-container > summary').first();
  private readonly cartDrawerOpen = this.page.locator('cart-drawer details.cart-drawer-container[open]');

  constructor(page: Page) {
    super(page);
  }

  async isVisible(): Promise<boolean> {
    return this.container
      .waitFor({ state: 'visible' })
      .then(() => true)
      .catch(() => false);
  }

  async clickLogo(): Promise<void> {
    await this.logoLink.click();
  }

  async openSearch(): Promise<void> {
    // The desktop search box is always rendered; just focus it.
    await this.searchInput.click();
  }

  async search(term: string): Promise<void> {
    await this.searchInput.fill(term);
    await this.searchInput.press('Enter');
  }

  /** The always-visible desktop search box is present. */
  async isSearchInputVisible(): Promise<boolean> {
    return this.searchInput
      .waitFor({ state: 'visible' })
      .then(() => true)
      .catch(() => false);
  }

  /** Placeholder text of the desktop search input. */
  async searchPlaceholder(): Promise<string> {
    return (await this.searchInput.getAttribute('placeholder')) ?? '';
  }

  /** Type into the search box without submitting (to trigger suggestions). */
  async typeInSearch(term: string): Promise<void> {
    await this.searchInput.click();
    await this.searchInput.fill(term);
  }

  /**
   * Whether the Wizzy suggestions/results dropdown has opened. The widget mounts
   * a results panel (class contains "wizzy" + result/suggest, or an autocomplete
   * container) when a term is typed.
   */
  async hasSuggestionDropdown(): Promise<boolean> {
    const dropdown = this.page
      .locator(
        '.wizzy-search-results, [class*="wizzy" i][class*="result" i], [class*="wizzy" i][class*="suggest" i], [class*="autocomplete" i]'
      )
      .filter({ visible: true })
      .first();
    return dropdown
      .waitFor({ state: 'visible', timeout: 8_000 })
      .then(() => true)
      .catch(() => false);
  }

  /**
   * Focus the header search box so the Wizzy search popup opens. On desktop the
   * popup is signalled by the `bv-search-popup=1` URL parameter the widget sets.
   */
  async openSearchPopup(): Promise<void> {
    await this.searchInput.click();
    await this.page.waitForTimeout(1_200);
  }

  /** Whether the Wizzy search popup is currently open. */
  async isSearchPopupOpen(): Promise<boolean> {
    if (/[?&]bv-search-popup=1/.test(this.page.url())) return true;
    return this.page
      .locator('[class*="bv-search" i], [class*="search-popup" i], .wizzy-search-results')
      .filter({ visible: true })
      .first()
      .waitFor({ state: 'visible', timeout: 4_000 })
      .then(() => true)
      .catch(() => false);
  }

  /** Close the search popup (Escape, then fall back to clicking the logo area). */
  async closeSearchPopup(): Promise<void> {
    await this.page.keyboard.press('Escape').catch(() => {});
    await this.page.waitForTimeout(600);
  }

  /** Whether the search input currently holds focus. */
  async isSearchInputFocused(): Promise<boolean> {
    return this.searchInput.evaluate((el) => el === document.activeElement).catch(() => false);
  }

  /** Current text in the search input. */
  async searchInputValue(): Promise<string> {
    return (await this.searchInput.inputValue().catch(() => '')) ?? '';
  }

  // --- Desktop Wizzy search popup (`.custom-search-panel.csr-swap-host`) ------
  private readonly suggestionPanel = this.page.locator('.custom-search-panel').first();

  /** Whether the Wizzy suggestion panel is rendered and visible. */
  async isSuggestionPanelOpen(): Promise<boolean> {
    return this.suggestionPanel
      .waitFor({ state: 'visible', timeout: 8_000 })
      .then(() => true)
      .catch(() => false);
  }

  async hasTrendingSection(): Promise<boolean> {
    return (await this.page.locator('.custom-search-trending').filter({ visible: true }).count()) > 0;
  }

  async hasTopProductsSection(): Promise<boolean> {
    return (await this.page.locator('.custom-search-top-products').filter({ visible: true }).count()) > 0;
  }

  /** Whether the suggestion panel contains a visible chip/link with this text. */
  async panelHasText(text: string | RegExp): Promise<boolean> {
    return (
      (await this.suggestionPanel.getByText(text).filter({ visible: true }).count()) > 0
    );
  }

  /** Click a chip/link in the suggestion panel by its text (navigates). */
  async clickPanelChip(text: string | RegExp): Promise<void> {
    await this.suggestionPanel
      .locator('a, button, [class*="chip" i], [class*="pill" i], [class*="tag" i]')
      .filter({ hasText: text })
      .filter({ visible: true })
      .first()
      .click({ force: true });
  }

  /** Every product handle linked anywhere in the open suggestion panel. */
  async panelProductHandles(): Promise<string[]> {
    const hrefs = await this.suggestionPanel
      .locator('a[href*="/products/"]')
      .evaluateAll((els) =>
        els.map((a) => ((a as HTMLAnchorElement).getAttribute('href') || '').split('/products/')[1]?.split('?')[0] || ''),
      )
      .catch(() => [] as string[]);
    return [...new Set(hrefs.filter((h) => h.length > 0))];
  }

  /** Product handles shown in the popup's Top Products / Best Sellers row. */
  async topProductHandles(): Promise<string[]> {
    const hrefs = await this.page
      .locator('.custom-search-top-products a[href*="/products/"]')
      .evaluateAll((els) =>
        els.map((a) => ((a as HTMLAnchorElement).getAttribute('href') || '').split('/products/')[1]?.split('?')[0] || ''),
      )
      .catch(() => [] as string[]);
    return [...new Set(hrefs.filter((h) => h.length > 0))];
  }

  /** Add the first Top Products card in the popup to the cart. */
  async addFirstTopProduct(): Promise<void> {
    const card = this.page.locator('.custom-search-top-products .top-products-card').first();
    const btn = card.locator('button, [class*="atc" i], [class*="cart" i]').filter({ visible: true }).first();
    const target = (await btn.count()) > 0 ? btn : card;
    await target.evaluate((el) => {
      const inner = (el.querySelector('button, .button, a') as HTMLElement) || (el as HTMLElement);
      inner.click();
    }).catch(() => {});
  }

  /** The search input's maxlength attribute as a number (0 if unset). */
  async searchMaxLength(): Promise<number> {
    const m = await this.searchInput.getAttribute('maxlength').catch(() => null);
    return m ? parseInt(m, 10) : 0;
  }

  /** Type into the search box respecting browser maxlength (per-keystroke). */
  async typeSequential(term: string): Promise<void> {
    await this.searchInput.click();
    await this.searchInput.fill('');
    await this.searchInput.pressSequentially(term, { delay: 5 });
  }

  /** Clear the search input. */
  async clearSearch(): Promise<void> {
    await this.searchInput.click();
    await this.searchInput.fill('');
    await this.page.waitForTimeout(800);
  }

  async openCart(): Promise<void> {
    await this.cartToggle.click();
  }

  // The header cart badge is a `.cart-count-bubble` rendered inside
  // `#cart-icon-bubble`. It is ABSENT when the cart is empty and, once items are
  // added, its first text line is the item count (e.g. "1\n1 item").
  private readonly cartBadge = this.page.locator('#cart-icon-bubble .cart-count-bubble').first();

  /**
   * The numeric value shown on the header cart badge. Returns 0 when the badge
   * is absent/hidden (empty cart), otherwise the leading count number.
   */
  async cartBadgeCount(): Promise<number> {
    if ((await this.cartBadge.count()) === 0) return 0;
    const txt = (await this.cartBadge.innerText().catch(() => '')).trim();
    const m = txt.match(/\d+/);
    return m ? parseInt(m[0], 10) : 0;
  }

  async isCartDrawerOpen(): Promise<boolean> {
    return this.cartDrawerOpen
      .waitFor({ state: 'attached' })
      .then(() => true)
      .catch(() => false);
  }

  async clickLogin(): Promise<void> {
    // This theme only exposes the account/login link inside the mobile menu
    // drawer — there is no visible desktop header entry point — so navigate to
    // the login destination directly rather than through a hidden control.
    await this.goto('/account/login');
  }
}

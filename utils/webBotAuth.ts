import { BrowserContext } from '@playwright/test';

/**
 * Web Bot Auth — attach HTTP Message Signatures that identify this automation as
 * a *verified bot* to Cloudflare, so the storefront's Cloudflare layer waves it
 * through instead of serving a "Just a moment…" managed challenge.
 *
 * This is the modern, captcha-free counterpart to `pages/CloudflareChallenge.ts`
 * (which solves the *Turnstile* widget via 2Captcha). The signature headers below
 * are honoured by Cloudflare's Web Bot Auth, including on the Shopify AJAX API
 * paths (`/cart.js`, `/products/*.js`, `/cart/add.js`) that the invisible managed
 * challenge rate-limits — the one thing 2Captcha cannot clear.
 *
 * The signature is minted upstream (by the team/manager) and pasted in via the
 * `WBA_*` env vars; the hard-coded values are the current fallback. A signature
 * has a `created`/`expires` window baked into `Signature-Input`, so when runs
 * start getting challenged again, refresh these values (env first) rather than
 * reaching for 2Captcha.
 */

export const WEB_BOT_AUTH_HEADERS: Record<string, string> = {
  Signature:
    process.env.WBA_SIGNATURE ||
    'sig1=:6RVFu1spNnxEB/2ucanrpVz+hdMctGmyAVk80n1cSUI9Jjd1V7LXuSMl7nDQj2/+aXR56yQohZb/2S3Y2/rSCQ==:',
  'Signature-Input':
    process.env.WBA_SIGNATURE_INPUT ||
    'sig1=("@authority" "signature-agent");keyid="SjjyXvQ2cGhsRXs9DXEaV6ClyCun0Pj5yxjV67dLGOk";' +
      'nonce="v/zenvXMzz5yNet3oY+WMoXYrzjlMh4vez0TEPdfZCXEw+Wf3928nFzmhU0VrfGuYZdIoTU4AsQVX2pScdUA0w==";' +
      'tag="web-bot-auth";created=1796105018;expires=1803881018',
  // The surrounding quotes are part of the header value.
  'Signature-Agent': process.env.WBA_SIGNATURE_AGENT || '"https://shopify.com"',
};

/**
 * Build a regex that matches only our own storefront origin (apex + www), so the
 * signature headers are never leaked onto third-party requests (analytics, CDNs,
 * payment providers, …). Derived from BASE_URL when possible, with the Bellavita
 * apex as the fallback.
 */
function ownOriginPattern(): RegExp {
  let host = 'bellavitaorganic.com';
  try {
    host = new URL(process.env.BASE_URL || 'https://bellavitaorganic.com/').hostname.replace(
      /^www\./,
      ''
    );
  } catch {
    /* keep fallback */
  }
  const escaped = host.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`^https://(www\\.)?${escaped}/`);
}

/**
 * Attach the Web Bot Auth signature headers to every first-party request made by
 * the given browser context. Call this once per context, before the first
 * navigation (in global setup and in the per-test `context` fixture).
 *
 * `debug: true` (or WBA_DEBUG=1) logs the signature-agent seen on each
 * first-party request, matching the manager's original verification snippet.
 */
export async function attachWebBotAuth(
  context: BrowserContext,
  options: { debug?: boolean } = {}
): Promise<void> {
  const pattern = ownOriginPattern();

  await context.route(pattern, (route) => {
    const request = route.request();
    route.continue({ headers: { ...request.headers(), ...WEB_BOT_AUTH_HEADERS } });
  });

  if (options.debug || process.env.WBA_DEBUG === '1') {
    context.on('request', (request) => {
      if (pattern.test(request.url())) {
        // eslint-disable-next-line no-console
        console.log('[web-bot-auth]', request.url(), request.headers()['signature-agent']);
      }
    });
  }
}

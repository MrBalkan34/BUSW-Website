/**
 * Conversion events for the site's Google tag. The page's consent script (js/consent-init.js) owns the choice: its `track`
 * pushes to `dataLayer` only when the visitor accepted cookies, so declining (or not choosing) means nothing is recorded.
 * When that script is absent (the dev server, tests) this does nothing. No event carries personal data or a price.
 */
interface ConsentApi {
  track(name: string, details?: Record<string, string>): void;
}

export function trackConversion(name: "builder_submitted", details?: Record<string, string>): void {
  const consent = (globalThis as { BUSW_CONSENT?: ConsentApi }).BUSW_CONSENT;
  try {
    consent?.track(name, details);
  } catch {
    // Measurement must never get in the way of a submission.
  }
}

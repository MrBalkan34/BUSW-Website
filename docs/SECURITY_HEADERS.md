# Security headers and the Content Security Policy

`vercel.json` (repository root) sets the site's security headers. It is **generated**: do not edit it by hand.

```bash
cd apps/website-builder
node tools/update-vercel-config.mjs      # rewrites ../../vercel.json
```

Run that after changing any **inline script** on any page (the language bootstrap; the Google tag is no longer inline, it is loaded by `js/consent-init.js`), because the policy
lists the SHA-256 hash of every inline script. A test (`tests/security-headers.test.ts`) fails when `vercel.json` is out of step
with the pages, and when a page has an inline script the policy would not allow.

## What is sent

| Header | Value | State |
|---|---|---|
| `X-Content-Type-Options` | `nosniff` | enforced |
| `X-Frame-Options` | `DENY` | enforced (this is what stops the site being framed) |
| `Referrer-Policy` | `strict-origin-when-cross-origin` | enforced |
| `Permissions-Policy` | camera, microphone, geolocation, payment, usb, serial, bluetooth all off | enforced |
| `Content-Security-Policy-Report-Only` | see below | **report only** |

Vercel already sends `Strict-Transport-Security`.

## The policy, and why it is Report-Only for now

The policy is `default-src 'self'` plus: the hashes of the inline scripts, Google Tag Manager and Google Ads domains for
scripts, images, connections and frames (from Google's "Use Tag Manager with a CSP" guide), `style-src 'unsafe-inline'` (the
builders' site preview carries its own `<style>` block), `data:` images for the two builders only, `form-action 'self' mailto:`,
`object-src 'none'`, `base-uri 'self'` and `frame-ancestors 'none'`.

It was tested locally against every page in both languages, the inquiry form, both builders and a builder submission, with
Google's scripts really loading. That found one gap (the Ads remarketing tag loads a script from
`googleads.g.doubleclick.net`, which Google's list does not mention), now fixed. It is still **Report-Only**, so it blocks nothing,
because tags in the Tag Manager container can change without any change to this repository, and Google serves some requests from
a country-specific domain (`www.google.<TLD>`) that a policy cannot wildcard. Only `google.com` and `google.com.tr` are listed.

Frame protection is not weakened by this: `frame-ancestors` is ignored in a Report-Only policy, so `X-Frame-Options: DENY` is
what enforces it today.

### Reading the reports

Browsers send each violation to `/api/csp-report` (`api/csp-report.js`), which writes one line to the function log:
`csp-violation {"directive":"…","blocked":"…","page":"…","disposition":"report"}`, with query strings stripped. Read them in
Vercel under the project's **Logs** (search for `csp-violation`). You can also open the site with the browser's developer
tools open: Report-Only violations show as console messages.

### Switching to enforcing

When the logs have been clean for a while (and after any Tag Manager container change, test again):

1. In `tools/update-vercel-config.mjs` change `const CSP = "Content-Security-Policy-Report-Only"` to `"Content-Security-Policy"`.
2. Run the generator, run the tests, commit, deploy.
3. If a new Google domain turns up in the reports, add it to the `GOOGLE` lists in the same file.

## Related

- `docs/` is not deployed (see `.vercelignore`).
- The consent banner and the Google tag loader are described in `docs/CONSENT.md`.

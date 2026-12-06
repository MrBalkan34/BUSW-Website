# Cookie consent and the Google tag

How the site handles consent for Google Tag Manager (container `GTM-NSQ73H8C`) and Google Ads, how that was audited, and how
to change it. The wording of the banner is a draft; it needs the owner's (and, ideally, a lawyer's) review.

## What a visitor experiences

- **Nothing is requested from Google until the visitor accepts.** No `gtm.js`, no Ads or remarketing request, no Google cookie.
  Before a choice, and after "Decline", the page loads exactly as if the tag did not exist.
- A banner at the bottom of every page (and both builders) says what the tag is for and offers **Accept** and **Decline**. The two
  buttons have the same size, style and weight. The banner is not modal and does not take the focus when it first appears.
- The choice is kept in `localStorage` (`busw.consent`, with a timestamp) and asked again after 12 months.
- Every page's footer has **Cookie settings**, which reopens the banner so the choice can be changed. Declining after accepting
  removes Google's cookies for the site (`_ga*`, `_gcl_*`, `_gac_*`, `_gid`, `_gat*`, `_gads`, `_gpi`) and tells Google Tag Manager
  that consent is withdrawn.
- English and Turkish. The words follow the page's language (the `<html lang>` attribute), including when it changes while the
  banner is open.

## How it works

| File | Role |
| --- | --- |
| `js/consent-init.js` | First script in `<head>` of every page (and both builders). Sets Google Consent Mode v2 **defaults to denied** (`ad_storage`, `ad_user_data`, `ad_personalization`, `analytics_storage`, `functionality_storage`, `personalization_storage`; only `security_storage` is granted), exposes `window.BUSW_CONSENT`, and loads Tag Manager only once the choice is "accept" (immediately on later page views if it was accepted before). |
| `js/consent.js` | Last script in `<body>`. Draws the banner, handles the footer link, loads `css/consent.css`. |
| `css/consent.css` | Banner styles (self-contained, because the builders do not load `css/style.css`). |

`window.BUSW_CONSENT` has `state()` (`"granted"`, `"denied"` or `null`), `accept()`, `decline()`, `onChange(fn)` and
`track(name, details)`. `track` pushes an event to `dataLayer` **only when the visitor has accepted**; use it for every
conversion event so that none can be sent without consent.

There is no `<noscript>` iframe for Tag Manager: it would request `googletagmanager.com` from visitors without JavaScript
before any choice (and they could not be asked). Without JavaScript there is no tracking at all.

### Consent Mode: "basic" implementation

Because Tag Manager is not loaded until consent, this is Google's *basic* consent mode: no cookieless pings are sent for
visitors who decline. The consequence for the Ads account is that declining visitors are simply not measured (no modelled
conversions from them). The alternative, *advanced* mode, loads the tag always and lets it send cookieless pings while consent
is denied; that gives better modelling but sends visitor data to Google before consent, which is the thing this banner is meant
not to do. Changing it is a decision for the owner (it is a small change in `consent-init.js`, plus the privacy text).

## The GTM audit

What was installed: in `<head>`, `<script async src="https://www.googletagmanager.com/gtm.js?id=GTM-NSQ73H8C"></script>`
followed by `window.dataLayer = window.dataLayer || []; function gtag(){dataLayer.push(arguments);} gtag('js', new Date());`,
with no `<noscript>` iframe.

Findings:

- **The head block is what Google's current install page for a web container documents**: an async `gtm.js` loader with the
  container ID, followed by the `dataLayer`/`gtag('js', …)` lines. It is not broken or non-standard. An earlier note in this
  project called it non-standard; that was wrong and is corrected here.
- The older snippet (a self-invoking function that pushes `gtm.start` and `gtm.js` to `dataLayer`, then injects the script)
  and the `<noscript>` iframe are the *previous* documented install. The `<noscript>` part is optional and only matters for
  visitors without JavaScript; it is deliberately left out under consent gating (see above).
- The one real gap was ordering and consent: the tag loaded for everyone immediately, with no way to decline. That is what
  `consent-init.js` replaces. The container ID is now written once, in `js/consent-init.js` (a test checks that no page carries
  its own copy).
- Inside the container, tags (the Google Ads conversion linker and remarketing tag, observed in testing) should use **consent
  checks** (Tag settings, Consent settings, "Require additional consent for tag to fire") for `ad_storage`, `ad_user_data` and
  `ad_personalization`. Consent Mode's built-in checks cover Google's own tags automatically; any third-party tag added in the
  future must be configured by hand. This cannot be verified from the repository, so it is a note for whoever manages the
  container.

## Verified in a browser

On a clean profile (no stored choice): with the banner showing, `performance` listed **zero** requests outside the site; the
page had no `googletagmanager.com` script; `dataLayer` held only `consent default (denied)`. After Accept: `gtm.js`, then Ads
conversion/remarketing requests (`googleads.g.doubleclick.net`, `www.google.com/rmkt`, `…/ccm/collect`) with
`gcd=13r3r3r3r5l1` (consent granted). After Decline from the footer link: stored as denied, `consent update (denied)` pushed,
no Google cookies. After a reload with "denied" stored: zero external requests, banner hidden. Same on the two builders.
(The accept run sent real Google Ads page-view hits from `localhost`; they appear, if at all, as `localhost` traffic.)

## Events

Two conversion events are pushed to `dataLayer` through `BUSW_CONSENT.track`, so they exist only for visitors who accepted:

| Event | When | Extra data |
| --- | --- | --- |
| `inquiry_sent` | The contact form's server answered that the message was delivered (never for "not sent") | `inquiry_service`: one of `website`, `electron`, `social`, `other` |
| `builder_submitted` | The Website Builder's server accepted the submission and returned a reference | none |

Neither carries a name, email address, message, price or reference. They do nothing in Google Ads until the container has a
trigger (Custom Event with that name) and a conversion tag; that is set up in Tag Manager, not in this repository. The
Electron builder sends nothing, so it has no event.

## The privacy policy

`privacy.html` (English and Turkish) is linked from every footer, the inquiry form's notice, the banner and the Website
Builder's submit step. **It is a draft for legal review**: it describes what the code does today, and it leaves open the
things the owner has to decide (the legal entity and address of the controller, a retention period, whether to keep a
record of inquiries, the basis for transfers abroad to Vercel, Resend and Google). Update it whenever a new tag, form or
processor is added.

## Changing things

- Wording: `TEXT` in `js/consent.js`. Duration of a stored choice: `MAX_AGE_MS` in `js/consent-init.js`.
- A new Google domain a tag talks to: add it to `GOOGLE` in `apps/website-builder/tools/update-vercel-config.mjs`, then
  `node tools/update-vercel-config.mjs` (see `docs/SECURITY_HEADERS.md`).
- After changing anything in `apps/*/index.html`, rebuild the builders (`npm run build` in each) and commit the output.

// Builds ../../vercel.json: the site's security headers and its Content Security Policy.
//
// The policy lists, by SHA-256 hash, every inline <script> that the pages contain, so the policy can refuse any other
// inline script without 'unsafe-inline'. The hashes come from the pages themselves; run this after changing an inline
// script on any page (the Google tag snippet, the language bootstrap) and commit the result. A test fails if
// vercel.json is out of step with the pages.
//
//   node tools/update-vercel-config.mjs
import { createHash } from "node:crypto";
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = fileURLToPath(new URL("../../../", import.meta.url));

/** The pages whose inline scripts the policy must allow: every page at the root, plus the two built apps. */
function pageFiles(root) {
  return [...readdirSync(root).filter((f) => f.endsWith(".html")), "builder/index.html", "electron-builder/index.html"];
}

/** Hashes of every inline <script> (one without a src), in the form a CSP wants: 'sha256-…'. */
export function inlineScriptHashes(root = ROOT) {
  const hashes = new Set();
  for (const file of pageFiles(root)) {
    const html = readFileSync(root + file, "utf8").replace(/\r\n/g, "\n");
    for (const m of html.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/g)) {
      hashes.add(`'sha256-${createHash("sha256").update(m[1]).digest("base64")}'`);
    }
  }
  return [...hashes].sort();
}

// What the site really uses from Google (Tag Manager and Google Ads conversion and remarketing), taken from Google's
// "Use Tag Manager with a Content Security Policy" guide. The country-specific Google domain (www.google.<TLD>) cannot be
// written as a wildcard in a CSP, so the main one and Türkiye's are listed; add others if violations show them.
const GOOGLE = {
  // googleads.g.doubleclick.net is not in Google's script list, but the Ads remarketing tag loads a script from it (seen in testing).
  script: ["https://www.googletagmanager.com", "https://www.googleadservices.com", "https://googleads.g.doubleclick.net", "https://www.google.com", "https://www.google.com.tr"],
  img: [
    "https://www.googletagmanager.com", "https://www.googleadservices.com", "https://googleads.g.doubleclick.net", "https://*.g.doubleclick.net",
    "https://ad.doubleclick.net", "https://pagead2.googlesyndication.com", "https://www.google.com", "https://www.google.com.tr",
  ],
  connect: [
    "https://www.googletagmanager.com", "https://www.googleadservices.com", "https://*.g.doubleclick.net", "https://ad.doubleclick.net",
    "https://pagead2.googlesyndication.com", "https://www.google.com", "https://www.google.com.tr", "https://*.google-analytics.com",
    "https://*.analytics.google.com",
  ],
  frame: ["https://www.googletagmanager.com", "https://td.doubleclick.net"],
};

/**
 * The policy. `data:` images are allowed only for the builders, which keep a client's pictures as data URLs. Everything
 * else is the site's own files plus the Google services above. Violations are reported to /api/csp-report.
 */
export function policy({ hashes, builder }) {
  return [
    "default-src 'self'",
    `script-src 'self' ${[...hashes, ...GOOGLE.script].join(" ")}`,
    // The builders render a client's site in a preview whose own <style> block inherits this policy.
    "style-src 'self' 'unsafe-inline'",
    `img-src 'self' ${builder ? "data: " : ""}${GOOGLE.img.join(" ")}`,
    `connect-src 'self' ${GOOGLE.connect.join(" ")}`,
    `frame-src ${GOOGLE.frame.join(" ")}`,
    "font-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self' mailto:",
    "frame-ancestors 'none'",
    "report-uri /api/csp-report",
  ].join("; ");
}

const header = (key, value) => ({ key, value });

export function buildVercelConfig(root = ROOT) {
  const hashes = inlineScriptHashes(root);
  // Report-Only for now: browsers log what the policy WOULD block, and nothing breaks. Change the key to
  // "Content-Security-Policy" to enforce it once the reports are clean.
  const CSP = "Content-Security-Policy-Report-Only";
  return {
    $schema: "https://openapi.vercel.sh/vercel.json",
    headers: [
      {
        source: "/(.*)",
        headers: [
          header("X-Content-Type-Options", "nosniff"),
          // Enforced now (frame-ancestors in a Report-Only policy is ignored): nobody may put the site in a frame.
          header("X-Frame-Options", "DENY"),
          header("Referrer-Policy", "strict-origin-when-cross-origin"),
          header("Permissions-Policy", "camera=(), microphone=(), geolocation=(), payment=(), usb=(), serial=(), bluetooth=()"),
        ],
      },
      { source: "/((?!builder(?:/|$)|electron-builder(?:/|$)).*)", headers: [header(CSP, policy({ hashes, builder: false }))] },
      { source: "/builder/:path*", headers: [header(CSP, policy({ hashes, builder: true }))] },
      { source: "/electron-builder/:path*", headers: [header(CSP, policy({ hashes, builder: true }))] },
    ],
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  writeFileSync(ROOT + "vercel.json", `${JSON.stringify(buildVercelConfig(), null, 2)}\n`);
  console.log("wrote vercel.json");
}

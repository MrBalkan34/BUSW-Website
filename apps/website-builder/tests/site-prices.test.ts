import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { JSDOM } from "jsdom";
import { describe, expect, it } from "vitest";
import { CATALOGUE } from "../src/pricing/catalogue";
import { formatMoney } from "../src/pricing/format";
import { REGIONS } from "../src/pricing/regions";

/**
 * The "from" prices on the Services page. They come from the Website Builder's own catalogue through a generated file
 * (js/pricing-data.js), never from numbers typed into the page, and only the website's base price is shown: the
 * Electron catalogue is a draft that must not appear publicly, and social media management has no price list.
 */
// The generator is plain Node ESM that reads the TypeScript catalogue, so it is loaded the way Node loads it.
const { buildPricesFile, SITE_PRICE_ITEMS } = createRequire(import.meta.url)("../tools/update-site-prices.mjs") as { buildPricesFile(): string; SITE_PRICE_ITEMS: string[] };
const ROOT = import.meta.url.slice(0, import.meta.url.indexOf("apps/website-builder/"));
const read = (file: string): string => readFileSync(new URL(file, ROOT), "utf8");
const data = read("js/pricing-data.js");
const script = read("js/pricing.js");

type W = Window & typeof globalThis & { eval(code: string): unknown };
function open(pricingData: string | null) {
  const window = new JSDOM(read("services.html").replace(/<script[^>]*>[\s\S]*?<\/script>/g, ""), { url: "https://www.busoftwareworks.com/services.html", runScripts: "outside-only" }).window as unknown as W;
  if (pricingData !== null) window.eval(pricingData);
  window.eval(script);
  return window;
}
const block = (window: W): HTMLElement => window.document.querySelector<HTMLElement>("[data-price-item='base-website']")!;
const amount = (window: W, region: string): string => window.document.querySelector(`[data-price-region='${region}']`)!.textContent ?? "";

describe("js/pricing-data.js", () => {
  it("is exactly what the generator produces from the catalogue (run tools/update-site-prices.mjs after changing a price)", () => {
    expect(data.replace(/\r\n/g, "\n")).toBe(buildPricesFile());
  });

  it("publishes only the website's base price, in each region's own currency", () => {
    expect(SITE_PRICE_ITEMS).toEqual(["base-website"]);
    const window = open(data);
    for (const region of Object.values(REGIONS)) expect(amount(window, region.id)).toBe(formatMoney(CATALOGUE["base-website"].prices[region.id], region));
    expect(data).not.toMatch(/electron|desktop/i);
  });
});

describe("the Services page", () => {
  it("has no price typed into it", () => {
    expect(read("services.html")).not.toMatch(/[$€₺]\s?\d|\d\s?(USD|EUR|TRY|TL)\b/);
    for (const text of [JSON.stringify(read("js/i18n-strings.js").match(/"price\.[^"]+": "[^"]*"/g))]) expect(text).not.toMatch(/[$€₺]\s?\d/);
  });

  it("shows no price while the data is missing, rather than a wrong one", () => {
    expect(block(open(null)).hidden).toBe(true);
  });

  it("shows no price when the data lacks a region", () => {
    const partial = `window.BUSW_PRICES = { prices: { "base-website": { us: "$1", tr: "₺1" } } };`;
    expect(block(open(partial)).hidden).toBe(true);
  });

  it("shows the three starting prices once the data is there, with the estimate wording", () => {
    const window = open(data);
    expect(block(window).hidden).toBe(false);
    expect(block(window).textContent).toContain("Taxes are not included");
    expect(block(window).textContent).toContain("final quote");
    expect(window.document.body.textContent).not.toMatch(/Electron.*[$€₺]\s?\d/);
  });

  it("sits in the website card only", () => {
    const cards = [...open(data).document.querySelectorAll(".service-card")];
    expect(cards.filter((card) => card.querySelector("[data-price-item]"))).toHaveLength(1);
    expect(cards[0]?.querySelector("[data-price-item]")).toBeTruthy();
  });
});

import { describe, expect, it } from "vitest";
import { english } from "../src/i18n/translate";
import { exclusionKeysFor } from "../src/i18n/labels";
import { ANNUAL_HOSTING_AND_DOMAIN, CATALOGUE_VERSION, exclusionsFor } from "../src/pricing/catalogue";

/**
 * Price list 2026-12.1: a business in Türkiye gets the first year of hosting and domain with the website, then pays
 * ₺3,500 a year. It is information beside the estimate, not a charge, and "domain registration" is not listed as left
 * out for those clients. Nothing changes for the United States or elsewhere.
 */
describe("the Türkiye annual hosting and domain plan", () => {
  it("is part of catalogue 2026-12.1, for Türkiye only", () => {
    expect(CATALOGUE_VERSION).toBe("2026-12.1");
    expect(ANNUAL_HOSTING_AND_DOMAIN).toEqual({ tr: 350000 });
  });

  it("takes domain registration off the 'not included' list for Türkiye only", () => {
    expect(exclusionsFor("tr")).not.toContain("Domain registration");
    expect(exclusionsFor("us")).toContain("Domain registration");
    expect(exclusionsFor("intl")).toContain("Domain registration");
    expect(exclusionKeysFor("tr")).not.toContain("domain");
    expect(exclusionKeysFor("us")).toContain("domain");
    expect(exclusionKeysFor("tr")).toHaveLength(exclusionsFor("tr").length);
  });

  it("says the first year is included and what a later year costs", () => {
    expect(english.t("estimate.annual", { amount: "₺3.500" })).toBe("Hosting and domain: the first year is included with your website, with up to 30 minutes of edits. From the second year it is ₺3.500 per year.");
  });
});

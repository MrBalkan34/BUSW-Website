import { readFileSync, readdirSync } from "node:fs";
import { JSDOM } from "jsdom";
import { describe, expect, it } from "vitest";

/**
 * terms.html restates only what the site already says elsewhere (the estimate rules, the FAQ, the process and service
 * pages). These tests keep it honest: the sentences it shares with those places must stay identical in both languages,
 * and every page links to it.
 */
const ROOT = import.meta.url.slice(0, import.meta.url.indexOf("apps/website-builder/"));
const read = (file: string): string => readFileSync(new URL(file, ROOT), "utf8");
type Table = Record<string, string>;
const sandbox: { BUSW_STRINGS?: { en: Table; tr: Table } } = {};
new Function("window", read("js/i18n-strings.js"))(sandbox);
const { en, tr } = sandbox.BUSW_STRINGS!;

const SAME_AS: [terms: string, site: string][] = [
  ["t.base.1", "est.base.1"],
  ["t.base.2", "est.base.2"],
  ["t.base.3", "est.base.3"],
  ["t.base.4", "est.base.4"],
  ["t.base.5", "est.base.5"],
  ["t.base.6", "est.base.6"],
  ["t.rev", "faq.a4"],
  ["t.hosting", "faq.a6"],
  ["t.extra2", "est.extras.note"],
];

describe("terms.html", () => {
  it.each(SAME_AS)("says %s exactly as the site already says %s, in English and in Turkish", (terms, site) => {
    // The Online-stores note starts "Some work is never priced automatically." on the site; the terms keep only its list.
    const strip = (text: string): string => text.replace(/^(Some work is never priced automatically\.|Bazı işler hiçbir zaman otomatik fiyatlandırılmaz\.)\s*/, "");
    expect(strip(en[site]!)).toBe(en[terms]);
    expect(strip(tr[site]!)).toBe(tr[terms]);
  });

  it("restates the 'not included' list from the FAQ, in the same words", () => {
    expect(en["t.notin"]).toBe(en["faq.a5"]);
    expect(tr["t.notin"]).toBe(tr["faq.a5"]);
  });

  it("claims nothing about ownership, payment, cancellation or refunds, and says so", () => {
    const text = Object.entries(en).filter(([key]) => key.startsWith("t.")).map(([, value]) => value).join(" ");
    expect(text).not.toMatch(/you own|owned by|intellectual property|copyright|licen[cs]e|deposit|non-refundable|within \d+ days|governing law/i);
    expect(en["t.notcovered"]).toContain("does not set out who owns the finished work");
  });

  it("is marked as a draft pending legal review, visibly", () => {
    expect(en["t.updated"]).toContain("draft pending legal review");
    expect(tr["t.updated"]).toContain("taslak");
  });

  it("is linked from the footer of every page, including itself", () => {
    const pages = readdirSync(new URL(ROOT)).filter((f) => f.endsWith(".html"));
    expect(pages).toContain("terms.html");
    for (const page of pages) {
      const doc = new JSDOM(read(page)).window.document;
      expect(doc.querySelector('footer a[href$="terms.html"]'), page).toBeTruthy();
    }
  });
});

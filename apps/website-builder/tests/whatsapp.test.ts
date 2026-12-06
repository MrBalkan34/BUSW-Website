import { readFileSync, readdirSync } from "node:fs";
import { JSDOM } from "jsdom";
import { describe, expect, it } from "vitest";

/**
 * The WhatsApp links. js/whatsapp.js holds one clearly marked constant, BUSW_WHATSAPP_NUMBER. While it is empty every
 * WhatsApp link is hidden; with a valid number each one points at wa.me with the page's language for the first message.
 */
const ROOT = import.meta.url.slice(0, import.meta.url.indexOf("apps/website-builder/"));
const read = (file: string): string => readFileSync(new URL(file, ROOT), "utf8");
const source = read("js/whatsapp.js");
const stringsSource = read("js/i18n-strings.js");
const i18nSource = read("js/i18n.js");

const pages = readdirSync(new URL(ROOT)).filter((f) => f.endsWith(".html"));

function open(page: string, number: string, lang = "en") {
  const window = new JSDOM(read(page), { url: `https://www.busoftwareworks.com/${page}`, runScripts: "outside-only", pretendToBeVisual: true }).window as unknown as Window & typeof globalThis & { eval(code: string): unknown };
  window.localStorage.setItem("busw.lang", lang);
  window.matchMedia = ((query: string) => ({ matches: false, media: query, addEventListener() {}, removeEventListener() {} })) as never;
  window.eval(stringsSource);
  window.eval(i18nSource);
  window.eval(source.replace('var BUSW_WHATSAPP_NUMBER = "";', `var BUSW_WHATSAPP_NUMBER = ${JSON.stringify(number)};`));
  return window;
}
const items = (window: Window): HTMLElement[] => [...window.document.querySelectorAll<HTMLElement>("[data-whatsapp]")];
const linkOf = (el: HTMLElement): HTMLAnchorElement => (el.tagName === "A" ? el : el.querySelector("a")) as HTMLAnchorElement;

describe("js/whatsapp.js as committed", () => {
  it("has one marked constant, and either leaves it empty or holds a plausible international number", () => {
    const matches = [...source.matchAll(/var BUSW_WHATSAPP_NUMBER = "([^"]*)";/g)];
    expect(matches).toHaveLength(1);
    expect(matches[0]?.[1]).toMatch(/^([1-9][0-9]{7,14})?$/);
    expect(source).toContain("TO TURN WHATSAPP ON, SET THE NUMBER BELOW");
  });
});

describe.each(pages)("%s", (page) => {
  it("has a WhatsApp link in its footer", () => {
    const footer = open(page, "").document.querySelector("footer [data-whatsapp]");
    expect(footer).toBeTruthy();
  });

  it("hides every WhatsApp link while the number is empty", () => {
    for (const el of items(open(page, ""))) expect(el.hidden).toBe(true);
  });

  it("shows them, pointing at wa.me with an encoded first message, once there is a number", () => {
    const window = open(page, "905551234567");
    expect(items(window).length).toBeGreaterThan(0);
    for (const el of items(window)) {
      expect(el.hidden).toBe(false);
      expect(linkOf(el).getAttribute("href")).toBe(`https://wa.me/905551234567?text=${encodeURIComponent("Hello BUSW, I would like to talk about a project.")}`);
      expect(linkOf(el).getAttribute("rel")).toContain("noopener");
    }
  });
});

describe("the WhatsApp links", () => {
  it.each(["", "0555 123 45 67", "+905551234567", "abc", "123"])("stay hidden for the invalid number %j", (number) => {
    for (const el of items(open("contact.html", number))) expect(el.hidden).toBe(true);
  });

  it("are on the contact page's direct-contact card and on the three request pages, as well as in the footers", () => {
    for (const page of ["contact.html", "website-request.html", "electron-request.html", "social-request.html"]) {
      expect(open(page, "905551234567").document.querySelectorAll("main [data-whatsapp]"), page).toHaveLength(1);
    }
  });

  it("start the chat in Turkish on a Turkish page, and follow a language change", () => {
    const window = open("contact.html", "905551234567", "tr");
    const link = linkOf(items(window)[0]!);
    expect(decodeURIComponent(link.getAttribute("href") ?? "")).toContain("Merhaba BUSW");
    (window.document.querySelector('[data-lang="en"]') as HTMLButtonElement).click();
    expect(decodeURIComponent(linkOf(items(window)[0]!).getAttribute("href") ?? "")).toContain("Hello BUSW");
  });
});

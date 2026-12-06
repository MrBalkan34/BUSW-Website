import { readFileSync } from "node:fs";
import { JSDOM } from "jsdom";
import { describe, expect, it, vi } from "vitest";
import { trackConversion } from "../src/submission/analytics";

/**
 * The consent loader (js/consent-init.js) and the banner (js/consent.js), run in jsdom exactly as the pages load them.
 * The rule they exist for: nothing is requested from Google, and no conversion is recorded, until the visitor accepts.
 */
const ROOT = import.meta.url.slice(0, import.meta.url.indexOf("apps/website-builder/"));
const read = (file: string): string => readFileSync(new URL(file, ROOT), "utf8");
const init = read("js/consent-init.js");
const banner = read("js/consent.js");

type W = Window & typeof globalThis & { eval(code: string): unknown; dataLayer: unknown[][]; BUSW_CONSENT: Api };
interface Api {
  state(): "granted" | "denied" | null;
  accept(): void;
  decline(): void;
  track(name: string, details?: Record<string, string>): void;
}

function open(options: { stored?: unknown; lang?: string; withBanner?: boolean } = {}): W {
  const window = new JSDOM(read("contact.html").replace(/<script[^>]*>[\s\S]*?<\/script>/g, ""), { url: "https://www.busoftwareworks.com/contact.html", runScripts: "outside-only", pretendToBeVisual: true }).window as unknown as W;
  if (options.lang) window.document.documentElement.setAttribute("lang", options.lang);
  if (options.stored !== undefined) window.localStorage.setItem("busw.consent", typeof options.stored === "string" ? options.stored : JSON.stringify(options.stored));
  window.eval(init);
  if (options.withBanner) {
    window.eval(banner);
    // jsdom fires DOMContentLoaded a moment later; the banner draws itself then, so fire it now.
    if (window.document.readyState === "loading") window.document.dispatchEvent(new window.Event("DOMContentLoaded"));
  }
  return window;
}

const googleScripts = (window: W): string[] => [...window.document.querySelectorAll("script[src]")].map((s) => s.getAttribute("src") ?? "").filter((src) => src.includes("googletagmanager"));
const events = (window: W, name: string): unknown[][] => window.dataLayer.filter((entry) => (entry as unknown as { event?: string }).event === name);
const consentCalls = (window: W): { kind: string; values: Record<string, string> }[] =>
  window.dataLayer.filter((entry) => entry[0] === "consent").map((entry) => ({ kind: String(entry[1]), values: entry[2] as Record<string, string> }));

describe("before the visitor chooses", () => {
  it("sets every consent signal to denied (security storage excepted) and loads nothing from Google", () => {
    const window = open();
    expect(window.BUSW_CONSENT.state()).toBeNull();
    expect(googleScripts(window)).toEqual([]);
    expect(consentCalls(window)).toHaveLength(1);
    const [first] = consentCalls(window);
    expect(first?.kind).toBe("default");
    expect(first?.values).toMatchObject({ ad_storage: "denied", ad_user_data: "denied", ad_personalization: "denied", analytics_storage: "denied", security_storage: "granted" });
  });

  it("records no conversion events", () => {
    const window = open();
    window.BUSW_CONSENT.track("inquiry_sent", { inquiry_service: "website" });
    expect(events(window, "inquiry_sent")).toEqual([]);
  });

  it("shows the banner, with Accept and Decline looking the same", () => {
    const window = open({ withBanner: true });
    const box = window.document.querySelector<HTMLElement>(".busw-consent")!;
    expect(box.hidden).toBe(false);
    const buttons = [...box.querySelectorAll("button")];
    expect(buttons.map((b) => b.textContent)).toEqual(["Accept", "Decline"]);
    expect(box.querySelector('a[href="/privacy.html"]')).toBeTruthy();
  });
});

describe("accepting", () => {
  it("grants consent, then loads Tag Manager once, and remembers the choice", () => {
    const window = open({ withBanner: true });
    window.document.querySelector<HTMLButtonElement>('[data-choice="accept"]')!.click();
    const calls = consentCalls(window);
    expect(calls.map((c) => c.kind)).toEqual(["default", "update"]);
    expect(calls[1]?.values).toMatchObject({ ad_storage: "granted", ad_user_data: "granted", ad_personalization: "granted", analytics_storage: "granted" });
    expect(googleScripts(window)).toEqual(["https://www.googletagmanager.com/gtm.js?id=GTM-NSQ73H8C"]);
    expect(window.BUSW_CONSENT.state()).toBe("granted");
    expect(window.document.querySelector<HTMLElement>(".busw-consent")!.hidden).toBe(true);
    window.BUSW_CONSENT.accept();
    expect(googleScripts(window)).toHaveLength(1);
  });

  it("then records conversion events", () => {
    const window = open({ withBanner: true });
    window.BUSW_CONSENT.accept();
    window.BUSW_CONSENT.track("inquiry_sent", { inquiry_service: "website" });
    expect(events(window, "inquiry_sent")).toHaveLength(1);
  });

  it("loads Tag Manager on a later visit, with consent granted before it loads", () => {
    const window = open({ stored: { choice: "granted", at: new Date().toISOString() }, withBanner: true });
    expect(window.document.querySelector<HTMLElement>(".busw-consent")!.hidden).toBe(true);
    expect(googleScripts(window)).toHaveLength(1);
    expect(consentCalls(window).map((c) => c.kind)).toEqual(["default", "update"]);
  });
});

describe("declining", () => {
  it("keeps everything denied, loads nothing, and remembers it", () => {
    const window = open({ withBanner: true });
    window.document.querySelector<HTMLButtonElement>('[data-choice="decline"]')!.click();
    expect(window.BUSW_CONSENT.state()).toBe("denied");
    expect(googleScripts(window)).toEqual([]);
    window.BUSW_CONSENT.track("inquiry_sent");
    expect(events(window, "inquiry_sent")).toEqual([]);
  });

  it("stays quiet on later visits", () => {
    const window = open({ stored: { choice: "denied", at: new Date().toISOString() }, withBanner: true });
    expect(window.document.querySelector<HTMLElement>(".busw-consent")!.hidden).toBe(true);
    expect(googleScripts(window)).toEqual([]);
  });

  it("withdraws consent when a visitor who accepted declines from the footer link", () => {
    const window = open({ withBanner: true });
    window.BUSW_CONSENT.accept();
    window.document.cookie = "_ga=1; path=/";
    window.document.querySelector<HTMLElement>("[data-consent-open]")?.click();
    window.BUSW_CONSENT.decline();
    expect(consentCalls(window).at(-1)).toMatchObject({ kind: "update", values: { ad_storage: "denied", analytics_storage: "denied" } });
    expect(window.document.cookie).not.toContain("_ga=");
    window.BUSW_CONSENT.track("inquiry_sent");
    expect(events(window, "inquiry_sent")).toEqual([]);
  });
});

describe("the stored choice", () => {
  it.each([
    ["a choice older than a year", { choice: "granted", at: new Date(Date.now() - 366 * 24 * 3600 * 1000).toISOString() }],
    ["a value that is not JSON", "granted"],
    ["a choice that is neither granted nor denied", { choice: "maybe", at: new Date().toISOString() }],
  ])("asks again for %s, and loads nothing", (_label, stored) => {
    const window = open({ stored, withBanner: true });
    expect(window.BUSW_CONSENT.state()).toBeNull();
    expect(window.document.querySelector<HTMLElement>(".busw-consent")!.hidden).toBe(false);
    expect(googleScripts(window)).toEqual([]);
  });
});

describe("the banner's words", () => {
  it("are Turkish on a Turkish page, with the same two choices, and follow a language change", async () => {
    const window = open({ lang: "tr", withBanner: true });
    const box = window.document.querySelector<HTMLElement>(".busw-consent")!;
    expect([...box.querySelectorAll("button")].map((b) => b.textContent)).toEqual(["Kabul et", "Reddet"]);
    window.document.documentElement.setAttribute("lang", "en");
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect([...box.querySelectorAll("button")].map((b) => b.textContent)).toEqual(["Accept", "Decline"]);
  });

  it("can be opened again from a Cookie settings link", () => {
    const window = open({ stored: { choice: "denied", at: new Date().toISOString() }, withBanner: true });
    const opener = window.document.createElement("button");
    opener.setAttribute("data-consent-open", "");
    window.document.body.appendChild(opener);
    opener.click();
    expect(window.document.querySelector<HTMLElement>(".busw-consent")!.hidden).toBe(false);
    expect(window.document.querySelector(".busw-consent-status")?.textContent).toContain("declined");
  });
});

describe("the builders' trackConversion", () => {
  it("does nothing when the consent script is absent", () => {
    expect(() => trackConversion("builder_submitted")).not.toThrow();
  });

  it("hands the event to the consent script, which alone decides whether to record it", () => {
    const track = vi.fn();
    vi.stubGlobal("BUSW_CONSENT", { track });
    trackConversion("builder_submitted");
    expect(track).toHaveBeenCalledWith("builder_submitted", undefined);
    vi.unstubAllGlobals();
  });

  it("never lets a failure in measurement escape", () => {
    vi.stubGlobal("BUSW_CONSENT", { track: () => { throw new Error("boom"); } });
    expect(() => trackConversion("builder_submitted")).not.toThrow();
    vi.unstubAllGlobals();
  });
});

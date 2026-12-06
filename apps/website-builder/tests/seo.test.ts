import { readdirSync, readFileSync } from "node:fs";
import { JSDOM } from "jsdom";
import { describe, expect, it } from "vitest";

/**
 * Search-engine plumbing for the public site at the repository root: robots.txt, sitemap.xml and (further down) the
 * canonical address of each page. The site's canonical host is https://www.busoftwareworks.com (the apex domain
 * redirects to it with a 308 in Vercel), and its real page addresses end in .html (clean URLs such as /about are 404).
 */
const ROOT = import.meta.url.slice(0, import.meta.url.indexOf("apps/website-builder/"));
const read = (file: string): string => readFileSync(new URL(file, ROOT), "utf8");
const HOST = "https://www.busoftwareworks.com";

/** The site's pages: every .html file at the repository root. */
const pages = readdirSync(new URL(ROOT)).filter((f) => f.endsWith(".html")).sort();
const isNoindex = (file: string): boolean => /<meta\s+name="robots"\s+content="[^"]*noindex/i.test(read(file));
/** The address a page is served at: the home page is the bare host, the others keep their .html name. */
const addressOf = (file: string): string => (file === "index.html" ? `${HOST}/` : `${HOST}/${file}`);

describe("robots.txt", () => {
  const robots = read("robots.txt");

  it("lets crawlers in, keeps them out of the API, and points at the sitemap", () => {
    expect(robots).toMatch(/^User-agent: \*$/m);
    expect(robots).toMatch(/^Allow: \/$/m);
    expect(robots).toMatch(/^Disallow: \/api\/$/m);
    expect(robots).toContain(`Sitemap: ${HOST}/sitemap.xml`);
  });

  it("does not block the builders, whose pages say noindex themselves", () => {
    expect(robots).not.toMatch(/Disallow:\s*\/(builder|electron-builder)/);
  });
});

describe("sitemap.xml", () => {
  const xml = read("sitemap.xml");
  const urls = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1] as string);

  it("is well-formed sitemap XML", () => {
    const doc = new JSDOM(xml, { contentType: "text/xml" }).window.document;
    expect(doc.documentElement.localName).toBe("urlset");
    expect(doc.documentElement.namespaceURI).toBe("http://www.sitemaps.org/schemas/sitemap/0.9");
  });

  it("lists absolute https URLs on the canonical host, once each", () => {
    expect(urls.length).toBeGreaterThan(0);
    for (const url of urls) expect(url.startsWith(`${HOST}/`), url).toBe(true);
    expect(new Set(urls).size).toBe(urls.length);
  });

  it("lists every public page and nothing else", () => {
    const indexable = pages.filter((file) => file !== "404.html" && !isNoindex(file));
    expect([...urls].sort()).toEqual(indexable.map(addressOf).sort());
  });
});

describe.each(pages.filter((file) => file !== "404.html" && !isNoindex(file)))("canonical address of %s", (file) => {
  const doc = new JSDOM(read(file)).window.document;

  it("has exactly one canonical link, in <head>, pointing at the page's own address", () => {
    const links = doc.querySelectorAll('link[rel="canonical"]');
    expect(links).toHaveLength(1);
    expect(links[0]?.parentElement?.tagName).toBe("HEAD");
    expect(links[0]?.getAttribute("href")).toBe(addressOf(file));
  });

  it("has an og:url that agrees with the canonical link", () => {
    const urls = doc.querySelectorAll('meta[property="og:url"]');
    expect(urls).toHaveLength(1);
    expect(urls[0]?.getAttribute("content")).toBe(addressOf(file));
  });
});

describe("pages that search engines should not index", () => {
  it("carry no canonical link, so they do not contradict their noindex", () => {
    for (const file of [...pages.filter(isNoindex), "../../builder/index.html", "../../electron-builder/index.html"]) {
      const html = file.startsWith("..") ? read(file.replace("../../", "")) : read(file);
      expect(html, file).not.toContain('rel="canonical"');
    }
  });
});

describe("404.html", () => {
  const html = read("404.html");
  const doc = new JSDOM(html).window.document;

  it("is not indexed and not in the sitemap", () => {
    expect(isNoindex("404.html")).toBe(true);
    expect(read("sitemap.xml")).not.toContain("404.html");
  });

  it("works at any address: every reference to the site's own files starts at the root", () => {
    const refs = [...doc.querySelectorAll("[href], [src]")].map((el) => el.getAttribute("href") ?? el.getAttribute("src") ?? "").filter((ref) => ref && !/^(https?:|mailto:|#)/.test(ref));
    expect(refs.length).toBeGreaterThan(8);
    for (const ref of refs) expect(ref.startsWith("/"), ref).toBe(true);
  });

  it("links back to the homepage and says so in English and Turkish", () => {
    expect(doc.querySelector('main a[href="/"]')).toBeTruthy();
    expect(doc.querySelector("h1")?.textContent).toBe("Page not found");
    expect(read("js/i18n-strings.js")).toContain('"nf.title": "Sayfa bulunamadı"');
  });
});

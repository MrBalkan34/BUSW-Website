// The tests need only a sliver of jsdom and of Node's file API, and neither ships types in this project.
declare module "jsdom" {
  export class JSDOM {
    constructor(html?: string, options?: Record<string, unknown>);
    window: Window & typeof globalThis & { eval(code: string): unknown };
  }
}

declare module "node:fs" {
  export function readFileSync(path: URL, encoding: "utf8"): string;
  export function readdirSync(path: URL): string[];
}

declare module "node:module" {
  export function createRequire(url: string): (id: string) => unknown;
}

declare module "node:crypto" {
  export function createHash(algorithm: string): { update(data: string): { digest(encoding: "base64"): string } };
}

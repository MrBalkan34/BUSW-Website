"use strict";

// POST /api/csp-report: receives the browser's Content Security Policy violation reports (the policy's report-uri) and
// writes one short line per report to the function log, where it can be read in Vercel. It stores nothing else and logs
// only the directive, the blocked address and the page, each without its query string, so no visitor details are kept.

const MAX_BODY_BYTES = 10_000;

const withoutQuery = (value) => (typeof value === "string" ? value.split("?")[0].split("#")[0].slice(0, 300) : "");

/** One report, in either of the two formats browsers send (legacy "csp-report" or the Reporting API's list). */
function summarize(body) {
  const list = Array.isArray(body) ? body.map((entry) => entry && entry.body).filter(Boolean) : [body && (body["csp-report"] || body)].filter(Boolean);
  return list.slice(0, 5).map((r) => ({
    directive: String(r["effective-directive"] || r.effectiveDirective || r["violated-directive"] || r.violatedDirective || "").slice(0, 80),
    blocked: withoutQuery(r["blocked-uri"] || r.blockedURL || r.blockedUri),
    page: withoutQuery(r["document-uri"] || r.documentURL || r.documentUri),
    disposition: String(r.disposition || "").slice(0, 20),
  }));
}

async function readBody(req) {
  if (req.body !== undefined && req.body !== null) {
    if (typeof req.body === "string") return JSON.parse(req.body);
    if (Buffer.isBuffer(req.body)) return JSON.parse(req.body.toString("utf8"));
    return req.body;
  }
  let size = 0;
  const chunks = [];
  for await (const chunk of req) {
    size += chunk.length;
    if (size > MAX_BODY_BYTES) throw new Error("too large");
    chunks.push(chunk);
  }
  return JSON.parse(Buffer.concat(chunks).toString("utf8"));
}

async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    res.statusCode = 405;
    return res.end();
  }
  try {
    for (const report of summarize(await readBody(req))) console.log("csp-violation " + JSON.stringify(report));
  } catch (error) {
    // A malformed report is not worth an error response; the browser would only retry it.
  }
  res.statusCode = 204;
  return res.end();
}

module.exports = handler;
module.exports.summarize = summarize;

import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { hasMessage, isRecord } from "../contract/index.mjs";
import { targets } from "../contract/lightbox.mjs";
import { buildCatalog } from "../release/catalog.mjs";
import { openWorkspace, ReviewError } from "../review/workspace.mjs";
import { batchReview } from "../suggest/lab.mjs";
import { compareBriefs } from "../suggest/compare.mjs";
import { offlineAdapter, suggest } from "../suggest/offline.mjs";

const assets = new Map(Object.entries({
  "/": ["./index.html", "text/html"],
  "/style.css": ["./style.css", "text/css"],
  "/src/workbench/app.mjs": ["./app.mjs", "text/javascript"],
  "/src/contract/index.mjs": ["../contract/index.mjs", "text/javascript"],
  "/src/contract/lightbox.mjs": ["../contract/lightbox.mjs", "text/javascript"],
  "/src/contract/places.mjs": ["../contract/places.mjs", "text/javascript"],
  "/src/runtime/messages.mjs": ["../runtime/messages.mjs", "text/javascript"],
  "/src/runtime/screen.mjs": ["../runtime/screen.mjs", "text/javascript"],
  "/src/proof/scenes.mjs": ["../proof/scenes.mjs", "text/javascript"],
  "/src/contract/brief.mjs": ["../contract/brief.mjs", "text/javascript"],
  "/src/proof/matrix.mjs": ["../proof/matrix.mjs", "text/javascript"],
  "/src/release/overview.mjs": ["../release/overview.mjs", "text/javascript"],
  "/src/review/briefs.mjs": ["../review/briefs.mjs", "text/javascript"],
  "/src/review/inventory.mjs": ["../review/inventory.mjs", "text/javascript"],
  "/src/runtime/sample.mjs": ["../runtime/sample.mjs", "text/javascript"],
  "/src/workbench/widgets.mjs": ["./widgets.mjs", "text/javascript"],
  "/src/workbench/inventory.mjs": ["./inventory.mjs", "text/javascript"],
  "/src/workbench/suggestion-lab.mjs": ["./suggestion-lab.mjs", "text/javascript"],
  "/src/workbench/proof-tools.mjs": ["./proof-tools.mjs", "text/javascript"],
  "/src/workbench/briefs.mjs": ["./briefs.mjs", "text/javascript"],
  "/src/workbench/catalog-compare.mjs": ["./catalog-compare.mjs", "text/javascript"],
  "/src/release/compare.mjs": ["../release/compare.mjs", "text/javascript"],
  "/src/workbench/lookup.mjs": ["./lookup.mjs", "text/javascript"],
  "/src/suggest/lexicon.mjs": ["../suggest/lexicon.mjs", "text/javascript"],
  "/src/workbench/review-pass.mjs": ["./review-pass.mjs", "text/javascript"],
  "/src/review/passes.mjs": ["../review/passes.mjs", "text/javascript"],
  "/src/release/pass-sheet.mjs": ["../release/pass-sheet.mjs", "text/javascript"],
  "/src/workbench/inspector.mjs": ["./inspector.mjs", "text/javascript"],
  "/src/proof/inspector.mjs": ["../proof/inspector.mjs", "text/javascript"],
  "/src/workbench/brief-comparison.mjs": ["./brief-comparison.mjs", "text/javascript"],
  "/src/release/suggestion-sheet.mjs": ["../release/suggestion-sheet.mjs", "text/javascript"],
  "/src/workbench/case-link.mjs": ["./case-link.mjs", "text/javascript"],
}));

function json(res, status, data, headers = {}) {
  res.writeHead(status, { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...headers });
  res.end(JSON.stringify(data, null, 2) + "\n");
}

async function readBody(req) {
  let bytes = 0;
  const chunks = [];
  for await (const chunk of req) {
    bytes += chunk.length;
    if (bytes <= 24_000) chunks.push(chunk);
  }
  if (bytes > 24_000) throw new ReviewError(413, "Request is too large.");
  try {
    const payload = JSON.parse(Buffer.concat(chunks).toString("utf8"));
    if (isRecord(payload)) return payload;
  } catch {
    // A malformed document is reported through the same HTTP contract as a non-object.
  }
  throw new ReviewError(400, "Expected a JSON object.");
}

function checkTarget(locale) {
  if (!targets.includes(locale)) throw new ReviewError(400, "Unknown target locale.");
}

function sameForms(left, right) {
  if (!left || !right) return false;
  return Object.keys(left).every((branch) => left[branch] === right[branch]) &&
    Object.keys(right).every((branch) => left[branch] === right[branch]);
}

function savedForms(state, locale) {
  return (key) => {
    const row = state.rows?.[locale]?.[key];
    if (!row) return null;
    if (row.approved && (!row.draft || sameForms(row.draft, row.approved.forms))) {
      return { forms: { ...row.approved.forms }, origin: "approved" };
    }
    if (row.draft) return { forms: { ...row.draft }, origin: "draft" };
    if (row.approved) return { forms: { ...row.approved.forms }, origin: "approved" };
    return null;
  };
}

export function createWorkbench({ workspace = openWorkspace(), adapter = offlineAdapter } = {}) {
  return createServer(async (req, res) => {
    try {
      const url = new URL(req.url, "http://localhost");
      if (req.method === "GET") {
        if (assets.has(url.pathname)) {
          const [path, contentType] = assets.get(url.pathname);
          const data = await readFile(new URL(path, import.meta.url));
          res.writeHead(200, { "content-type": contentType + "; charset=utf-8" });
          return res.end(data);
        }
        if (url.pathname === "/api/workspace") return json(res, 200, workspace.snapshot());
        if (url.pathname === "/api/catalog") {
          const locale = url.searchParams.get("locale");
          checkTarget(locale);
          return json(res, 200, buildCatalog(workspace.snapshot(), locale), {
            "content-disposition": 'attachment; filename="lightbox-' + locale + '.json"',
          });
        }
      }
      if (req.method === "POST" && url.pathname === "/api/suggestion-review") {
        const input = await readBody(req);
        checkTarget(input.locale);
        if (!["compact", "standard"].includes(input.brief) || !Array.isArray(input.keys) ||
            input.keys.length > 14 || input.keys.some(key => typeof key !== "string" || !hasMessage(key))) {
          throw new ReviewError(400, "Choose a valid suggestion brief and up to 14 messages.");
        }
        const state = workspace.snapshot();
        const lookup = savedForms(state, input.locale);
        return json(res, 200, await batchReview(input, options => suggest(adapter, { ...options, saved: lookup }),
          state));
      }
      if (req.method === "POST" && url.pathname === "/api/suggestion-compare") {
        const input = await readBody(req);
        checkTarget(input.locale);
        if (typeof input.key !== "string" || !hasMessage(input.key)) throw new ReviewError(400, "Unknown message key.");
        const state = workspace.snapshot();
        const lookup = savedForms(state, input.locale);
        const report = await compareBriefs(input.locale, input.key,
          options => suggest(adapter, { ...options, saved: lookup }), state);
        return json(res, 200, report);
      }
      if (req.method === "POST" && ["/api/suggest", "/api/save", "/api/approve"].includes(url.pathname)) {
        const data = await readBody(req);
        checkTarget(data.locale);
        if (typeof data.key !== "string" || !hasMessage(data.key)) throw new ReviewError(400, "Unknown message key.");
        if (url.pathname === "/api/suggest") {
          if (data.brief !== undefined && !["compact", "standard"].includes(data.brief)) {
            throw new ReviewError(400, "Unknown suggestion brief.");
          }
          const state = workspace.snapshot();
          return json(res, 200, await suggest(adapter, {
            key: data.key, locale: data.locale, brief: data.brief ?? "standard",
            saved: savedForms(state, data.locale),
          }));
        }
        return json(res, 200, url.pathname === "/api/save" ? workspace.save(data) : workspace.approve(data));
      }
      json(res, 404, { error: "Unknown route." });
    } catch (error) {
      if (!(error instanceof ReviewError)) console.error(error);
      json(res, error.status ?? 500, { error: error.status ? error.message : "Workbench request failed.", issues: error.issues ?? [] });
    }
  });
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const host = process.env.HOST ?? "127.0.0.1";
  const port = Number(process.env.PORT ?? 4400);
  const workspace = openWorkspace(process.env.TILELINGO_STATE ?? "var/workspace.json");
  createWorkbench({ workspace }).listen(port, host, () => console.log("TileLingo at http://" + host + ":" + port));
}

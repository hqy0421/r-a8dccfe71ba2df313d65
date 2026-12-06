import assert from "node:assert/strict";
import { once } from "node:events";
import test from "node:test";
import { messages } from "../src/contract/lightbox.mjs";
import { branchExamples, inspectFormRows } from "../src/proof/inspector.mjs";
import { matrixCases, digestProof } from "../src/proof/matrix.mjs";
import { diffCatalog, parseRelease } from "../src/release/compare.mjs";
import { passSheet } from "../src/release/pass-sheet.mjs";
import { briefStore } from "../src/review/briefs.mjs";
import { inventory, searchRows } from "../src/review/inventory.mjs";
import { newPass, passStore, reviewCount, updatePass } from "../src/review/passes.mjs";
import { openWorkspace } from "../src/review/workspace.mjs";
import { offlineAdapter } from "../src/suggest/offline.mjs";
import { reviewWords } from "../src/suggest/lexicon.mjs";
import { createWorkbench } from "../src/workbench/server.mjs";

function browserStorage() {
  const store = new Map();
  return { getItem: key => store.get(key) ?? null, setItem: (key, value) => store.set(key, value) };
}

function frenchEntries() {
  return Object.fromEntries(Object.keys(messages).map(key =>
    [key, offlineAdapter.propose({ locale: "fr", key, brief: "standard" })[0].forms]));
}

test("inventory distinguishes release approval from an invalid newer draft", () => {
  const workspace = openWorkspace();
  workspace.approve({ locale: "fr", key: "collection.title", forms: { text: "Album : {album}" }, revision: 0 });
  workspace.save({ locale: "fr", key: "collection.title", forms: { text: "Album" }, revision: 1 });
  const view = inventory(workspace.snapshot(), "fr");
  const [row] = searchRows(view, { screen: "collection", state: "needs-fix", query: "heading" });
  assert.equal(row.releaseReady, true);
  assert.match(row.issues[0].detail, /Missing placeholder/);
  assert.equal(view.screens.find(screen => screen.id === "share").releaseReady, 0);
});

test("release comparison checks two real catalogs and isolates changes by screen", () => {
  const original = { schema: "tilelingo.messages.v1", project: "lightbox", locale: "fr", revision: 1, dir: "ltr",
    messages: frenchEntries() };
  const updated = structuredClone(original);
  updated.revision = 2;
  updated.messages["navbar.brand"].text = "Nouvelle marque";
  const data = diffCatalog(parseRelease(JSON.stringify(original), "issued"), parseRelease(JSON.stringify(updated), "candidate"));
  assert.equal(data.changed, 1);
  assert.equal(data.touchedScreens, 3);
  assert.equal(data.rows.find(row => row.changed).forms[0].current, "Nouvelle marque");
});

test("saved briefs and screen reviews preserve identity and never write message approvals", () => {
  const storage = browserStorage();
  const library = briefStore(storage);
  const chosen = library.put({ name: "Short display", note: "", locale: "fr", key: "share.open", mode: "compact",
    screen: "share", count: 3, profile: "long" });
  assert.deepEqual(briefStore(storage).list()[0], chosen);
  assert.throws(() => library.put({ ...chosen.data, screen: "collection" }), /does not appear/);
  const passes = passStore(storage);
  const record = passes.save(newPass({ name: "Page <check>", reviewer: "Jo", screen: "share", locale: "fr" }, 3));
  assert.equal(reviewCount(record).pending, 5);
  const later = passes.save(updatePass(record, "share.open", { state: "layout", note: "Report <slot>" }), record);
  assert.equal(reviewCount(later).layout, 1);
  assert.match(passSheet(later), /Report &lt;slot&gt;/);
});

test("matrix uses the actual locale branches and ignores irrelevant counts for the share screen", () => {
  const combinations = matrixCases({ locale: "ar", pages: ["selection", "share"], sizes: ["standard"], examples: ["long"], counts: [2, 11] });
  assert.equal(combinations.length, 3);
  const samples = branchExamples("ar", "selection.ready",
    offlineAdapter.propose({ locale: "ar", key: "selection.ready", brief: "standard" })[0].forms, "mixed");
  assert.ok(samples.every(item => item.readings.length && item.readings[0].sample.branch === item.branch));
  const forms = inspectFormRows("fr", "collection.title", { text: "Album\u00a0: {album}" });
  assert.equal(forms.rows[0].characters[0].code, "U+00A0");
  assert.equal(digestProof([{ caseId: "a", screen: "selection", slot: "name", over: 4, oldOver: 0 }]).newOverflow, 1);
});

test("wording lookup uses whole words and never treats parameters as source vocabulary", () => {
  const workspace = openWorkspace();
  workspace.approve({ locale: "fr", key: "collection.title", forms: { text: "Album : {album}" }, revision: 0 });
  const examples = reviewWords(workspace.snapshot(), { locale: "fr", direction: "target", mode: "approved", query: "album" });
  assert.deepEqual(examples[0].hits[0].spans, [{ start: 0, end: 5 }]);
  assert.deepEqual(reviewWords(workspace.snapshot(), { locale: "fr", direction: "target", mode: "approved", query: "albu" }), []);
});

test("server compares actual provider responses without editing the workspace", async () => {
  const workspace = openWorkspace();
  const server = createWorkbench({ workspace });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  try {
    const response = await fetch("http://127.0.0.1:" + server.address().port + "/api/suggestion-compare", {
      method: "POST", body: JSON.stringify({ locale: "ar", key: "selection.ready" }),
    });
    assert.equal(response.status, 200);
    const report = await response.json();
    assert.equal(report.overlap, 2);
    assert.deepEqual(report.items.map(item => item.branches.length), [6, 6]);
    assert.equal(workspace.snapshot().revision, 0);
  } finally {
    server.closeAllConnections();
    server.close();
  }
});

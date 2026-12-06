import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { messages } from "../src/contract/lightbox.mjs";
import { openWorkspace } from "../src/review/workspace.mjs";
import { loadCatalog, resolveMessage } from "../src/runtime/messages.mjs";
import { createWorkbench } from "../src/workbench/server.mjs";

test("HTTP draft, approval, revision rejection, persistence and runtime readback", async (t) => {
  const directory = await mkdtemp(join(tmpdir(), "tilelingo-"));
  const file = join(directory, "workspace.json");
  const server = createWorkbench({ workspace: openWorkspace(file) });
  await new Promise((ready) => server.listen(0, "127.0.0.1", ready));
  t.after(async () => {
    await new Promise((done) => server.close(done));
    await rm(directory, { recursive: true, force: true });
  });
  const base = "http://127.0.0.1:" + server.address().port;
  const call = async (route, value) => {
    const response = await fetch(base + "/api/" + route, value === undefined ? undefined : {
      method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(value),
    });
    return { status: response.status, data: await response.json(), headers: response.headers };
  };

  assert.match(await (await fetch(base)).text(), /Lightbox localization/);
  assert.equal((await call("catalog?locale=ar")).status, 422);
  assert.equal((await call("suggest", { locale: "ar", key: "__proto__" })).status, 400);
  const code = { locale: "ar", key: "share.code", forms: { text: "رمز" }, revision: 0 };
  assert.equal((await call("save", code)).data.issues.length, 1);
  assert.equal((await call("approve", code)).status, 409);
  assert.equal((await call("approve", { ...code, revision: 1 })).status, 422);

  let revision = 1;
  for (const key of Object.keys(messages)) {
    const issued = await call("suggest", { key, locale: "ar" });
    const forms = issued.data.candidates[0].forms;
    const applied = await call("approve", { key, locale: "ar", revision, forms });
    assert.equal(applied.status, 200, key);
    revision = applied.data.state.revision;
  }
  const saved = await call("save", { ...code, revision });
  assert.equal(saved.status, 200);
  assert.equal(openWorkspace(file).snapshot().rows.ar["share.code"].draft.text, "رمز");
  const download = await call("catalog?locale=ar");
  assert.equal(download.status, 200);
  assert.match(download.headers.get("content-disposition"), /lightbox-ar\.json/);
  const catalog = loadCatalog(download.data);
  assert.equal(resolveMessage(catalog, "share.code", { code: "LB-7" }).text, "رمز المشاركة: (LB-7)");
  delete download.data.messages["share.code"];
  assert.throws(() => loadCatalog(download.data), /share\.code/);
  assert.equal((await call("catalog?locale=fr")).status, 422);
});

test("suggest describes both Open buttons and offers the sibling only as a reference", async (t) => {
  const workspace = openWorkspace();
  const server = createWorkbench({ workspace });
  await new Promise((ready) => server.listen(0, "127.0.0.1", ready));
  t.after(async () => {
    await new Promise((done) => server.close(done));
  });
  const base = "http://127.0.0.1:" + server.address().port;
  const post = async (route, value) => {
    const response = await fetch(base + "/api/" + route, {
      method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(value),
    });
    return { status: response.status, data: await response.json() };
  };

  assert.equal(workspace.snapshot().revision, 0);
  const first = await post("suggest", { locale: "fr", key: "collection.open" });
  assert.equal(first.status, 200);
  assert.equal(first.data.action.position, "Collection · open album (button)");
  assert.equal(first.data.action.action, "Opens the Selection tray");
  assert.deepEqual(first.data.peers.map(peer => peer.key), ["share.open"]);
  const [peer] = first.data.peers;
  assert.equal(peer.position, "Share card · open preview (button)");
  assert.equal(peer.action, "Opens the Collection");
  assert.equal(peer.saved, null, "nothing saved for the sibling yet");

  // Saving the sibling must not leak its wording into collection.open candidates.
  const approved = await post("approve", { locale: "fr", key: "share.open", forms: { text: "Voir l’aperçu" }, revision: 0 });
  assert.equal(approved.status, 200);
  const revision = approved.data.state.revision;
  const second = await post("suggest", { locale: "fr", key: "collection.open" });
  assert.equal(second.data.peers[0].saved.text, "Voir l’aperçu");
  assert.equal(second.data.peers[0].savedOrigin, "approved");
  const offered = second.data.candidates.map(candidate => candidate.forms.text);
  assert.ok(offered.every(text => text !== "Voir l’aperçu"), "sibling wording is never a candidate");
  assert.ok(second.data.candidates.every(candidate => candidate.action === "Opens the Selection tray"));
  // Requesting suggestions must not alter the workspace.
  assert.equal(workspace.snapshot().revision, revision);

  // A hand-saved draft is preserved through later suggestion requests and is
  // surfaced as the sibling's reference without ever becoming this draft's text.
  const handDraft = await post("save", { locale: "fr", key: "share.open", forms: { text: "Ouvrir l’aperçu" }, revision });
  assert.equal(handDraft.status, 200);
  const revised = handDraft.data.state.revision;
  const third = await post("suggest", { locale: "fr", key: "collection.open" });
  assert.equal(third.data.peers[0].saved.text, "Ouvrir l’aperçu");
  assert.equal(third.data.peers[0].savedOrigin, "draft");
  assert.equal(workspace.snapshot().revision, revised, "suggest leaves saved wording untouched");
  assert.equal(workspace.snapshot().rows.fr["share.open"].draft.text, "Ouvrir l’aperçu");
});

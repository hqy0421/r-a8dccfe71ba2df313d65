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

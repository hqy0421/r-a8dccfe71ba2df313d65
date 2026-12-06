import assert from "node:assert/strict";
import test from "node:test";
import { branchesFor, inspectMessage } from "../src/contract/index.mjs";
import { messages, targets } from "../src/contract/lightbox.mjs";
import { offlineAdapter, suggest } from "../src/suggest/offline.mjs";
import { resolveMessage } from "../src/runtime/messages.mjs";
import { makeScene } from "../src/proof/scenes.mjs";

test("Arabic branches are required and formatter uses the target category", async () => {
  assert.deepEqual(branchesFor("collection.images", "ar"), ["zero", "one", "two", "few", "many", "other"]);
  const { candidates: [proposal] } = await suggest(offlineAdapter, { locale: "ar", key: "collection.images" });
  const catalog = { locale: "ar", entries: { "collection.images": proposal.forms } };
  for (const [count, expected] of [[0,"zero"], [1,"one"], [2,"two"], [3,"few"], [11,"many"], [100,"other"]]) {
    const result = resolveMessage(catalog, "collection.images", { count });
    assert.equal(result.branch, expected);
    assert.equal(result.dir, "rtl");
    assert.match(result.text, /[٠-٩]/u);
  }
  assert.throws(() => resolveMessage(catalog, "collection.images", { count: "2" }), /Invalid count/);
  assert.throws(() => makeScene({ screen: "collection", profile: "regular", viewport: "compact", count: -1 }));
});

test("contract reports branch-specific variable and brace violations", () => {
  const failures = inspectMessage("selection.ready", "en", { one: "{count} photo", other: "{count} from {gallery" });
  assert.deepEqual(failures, [
    { branch: "one", detail: "Missing placeholder {album}." },
    { branch: "other", detail: "Unpaired or malformed placeholder braces." },
    { branch: "other", detail: "Missing placeholder {album}." },
  ]);
  assert.match(inspectMessage("share.code", "ar", { text: "\u202E{code}" })[0].detail, /directional/);
});

test("offline memory supplies conforming alternatives and accepts a replaceable provider", async () => {
  for (const locale of targets) {
    for (const key of Object.keys(messages)) {
      const { candidates } = await suggest(offlineAdapter, { locale, key, brief: "compact" });
      assert.equal(candidates.length, 2);
      assert.ok(candidates.every((option) => !option.issues.length), key + " in " + locale);
    }
  }
  const testAdapter = {
    id: "test",
    async propose(request) {
      assert.equal(request.role, "status");
      assert.deepEqual(request.branches, ["text"]);
      return [{ id: "draft", forms: { text: "Code seulement" } }];
    },
  };
  const result = await suggest(testAdapter, { key: "share.code", locale: "fr" });
  assert.equal(result.provider, "test");
  assert.match(result.candidates[0].issues[0].detail, /Missing placeholder/);
});

test("source fallback chooses English branch and English direction per slot", () => {
  const result = resolveMessage({ locale: "ar", entries: {} }, "collection.images", { count: 2 });
  assert.deepEqual(result, { text: "2 photos", locale: "en", branch: "other", dir: "ltr", origin: "source" });
});

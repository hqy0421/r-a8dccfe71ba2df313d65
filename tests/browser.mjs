import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { createWorkbench } from "../src/workbench/server.mjs";
import { messages } from "../src/contract/lightbox.mjs";

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.TILELINGO_PLAYWRIGHT ?? "playwright");
const server = createWorkbench();
await new Promise((ready) => server.listen(0, "127.0.0.1", ready));
let browser;
try {
  browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 1100, height: 900 }, acceptDownloads: true });
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("http://127.0.0.1:" + server.address().port);
  const notice = page.locator("#notice");
  await notice.filter({ hasText: "Workspace revision 0" }).waitFor();
  await page.locator("#locale").selectOption("ar");
  await page.locator("#message").selectOption("collection.title");
  await page.locator("#viewport").selectOption("compact");
  await page.locator("#forms textarea").fill("عنوان طويل للغاية ".repeat(15) + "{album}");
  const panel = page.locator("#preview article");
  assert.equal(await panel.getAttribute("dir"), "rtl");
  const title = panel.locator('[data-slot="album-title"]');
  assert.equal(await title.getAttribute("lang"), "ar");
  const width = await title.evaluate((el) => ({ box: el.clientWidth, content: el.scrollWidth }));
  assert.ok(width.box > 0 && width.content > width.box);
  await page.locator('#measurements tr[data-overflow="true"]').filter({ hasText: "album-title" }).waitFor();
  await page.locator("#forms textarea").fill("لا يوجد متغير");
  assert.match(await page.locator("#issues").innerText(), /Missing placeholder/);
  assert.equal(await title.getAttribute("lang"), "en");

  for (const key of Object.keys(messages)) {
    await page.locator("#message").selectOption(key);
    await page.getByRole("button", { name: "Get offline suggestions" }).click();
    await page.getByRole("button", { name: "Use suggestion" }).first().click();
    await page.getByRole("button", { name: "Approve", exact: true }).click();
    await notice.filter({ hasText: "Translation approved." }).waitFor();
  }
  const downloaded = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export approved catalog" }).click();
  const download = await downloaded;
  assert.equal(download.suggestedFilename(), "lightbox-ar.json");
  await notice.filter({ hasText: "Catalog exported." }).waitFor();
  await page.locator("#import").setInputFiles(await download.path());
  await page.locator("#preview-mode").filter({ hasText: "imported ar" }).waitFor();
  await page.locator("#profile").selectOption("mixed");
  await page.locator("#screen").selectOption("share");
  assert.equal(await panel.locator('[data-slot="share-code"]').innerText(), "رمز المشاركة: (AX-09/42)");
  await page.locator("#screen").selectOption("collection");
  await page.locator("#count").fill("11");
  const count = panel.locator('[data-slot="image-count"]');
  assert.equal(await count.getAttribute("data-branch"), "many");
  assert.match(await count.innerText(), /١١/u);
  await panel.locator('[data-slot="open-album"]').click();
  await panel.locator('[data-slot="keep-selection"]').click();
  assert.match(await panel.locator('[data-slot="saved-state"]').innerText(), /North-12/);
  await page.locator("#measurements").getByText("saved-state").waitFor();
  assert.deepEqual(errors, []);
  if (process.env.TILELINGO_SCREENSHOT) await page.screenshot({ path: process.env.TILELINGO_SCREENSHOT, fullPage: true });
  console.log("Arabic Chromium journey: contract rejection, compact overflow, approval, export/readback, plural and live action.");
} finally {
  await browser?.close();
  await new Promise((done) => server.close(done));
}

import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { createWorkbench } from '../src/workbench/server.mjs';

async function until(predicate, description) {
  for (let attempt = 0; attempt < 100; attempt++) {
    if (await predicate()) return;
    await delay(70);
  }
  throw new Error('Timed out: ' + description);
}

async function connect(child) {
  let info = '';
  let failure;
  child.stderr.on('data', chunk => { info += chunk; });
  child.once('error', error => { failure = error; });
  await until(() => {
    if (failure) throw failure;
    return info.includes('DevTools listening on ws://127.0.0.1:');
  }, 'local browser started');
  const port = /DevTools listening on ws:\/\/127\.0\.0\.1:(\d+)/.exec(info)[1];
  const tabs = await (await fetch('http://127.0.0.1:' + port + '/json/list')).json();
  const socket = new WebSocket(tabs.find(item => item.type === 'page').webSocketDebuggerUrl);
  await once(socket, 'open');
  let sequence = 0;
  const pending = new Map();
  socket.addEventListener('message', event => {
    const result = JSON.parse(event.data);
    if (pending.has(result.id)) pending.get(result.id)(result);
  });
  async function send(method, params = {}) {
    const id = ++sequence;
    let timer;
    const reply = await new Promise((resolve, reject) => {
      timer = setTimeout(() => reject(new Error('Browser request timed out: ' + method)), 8_000);
      pending.set(id, resolve);
      socket.send(JSON.stringify({ id, method, params }));
    }).finally(() => {
      clearTimeout(timer);
      pending.delete(id);
    });
    if (reply.error) throw new Error(reply.error.message);
    return reply.result;
  }
  return {
    close: () => socket.close(), send,
    async evaluate(action) {
      const outcome = await send('Runtime.evaluate', {
        expression: '(' + action.toString() + ')()', returnByValue: true, awaitPromise: true,
      });
      if (outcome.exceptionDetails) throw new Error(outcome.exceptionDetails.exception?.description ?? outcome.exceptionDetails.text);
      return outcome.result.value;
    },
  };
}

const directory = await mkdtemp(join(tmpdir(), "tilelingo-browser-"));
const server = createWorkbench();
server.listen(0, "127.0.0.1");
await once(server, "listening");
const origin = "http://127.0.0.1:" + server.address().port;
const browser = spawn(process.env.CHROMIUM_BIN ?? "chromium", [
  "--headless", "--disable-gpu", "--remote-debugging-port=0", "--remote-debugging-address=127.0.0.1",
  "--user-data-dir=" + join(directory, "profile"), "about:blank",
], { stdio: ["ignore", "ignore", "pipe"] });
const stopped = new Promise(resolve => browser.once("close", resolve));
let page;
try {
  page = await connect(browser);
  const evaluate = page.evaluate;
  await page.send("Emulation.setDeviceMetricsOverride", { width: 1240, height: 900, deviceScaleFactor: 1, mobile: false });
  await page.send("Page.navigate", { url: origin + "/?case=lightbox&locale=ar&key=selection.ready&screen=selection&profile=mixed&viewport=compact&brief=standard&count=11" });
  await until(() => evaluate(() => document.querySelector("#preview [data-slot=selection-count]") && document.querySelector("#locale").value === "ar"), "linked editor");
  await evaluate(() => {
    document.querySelector("#suggestion-tool").click();
    [...document.querySelectorAll("dialog[open] button")].find(button => button.textContent === "Assess suggestions").click();
  });
  await until(() => evaluate(() => document.querySelector(".brief-compare button")), "review of genuine suggestions");
  await evaluate(() => document.querySelector(".brief-compare button").click());
  await until(() => evaluate(() => document.querySelector(".brief-compare").textContent.includes("Both briefs checked")), "comparison of real provider output");
  await evaluate(() => {
    document.querySelector("dialog").close();
    document.querySelector("#matrix-tool").click();
    [...document.querySelectorAll("dialog[open] button")].find(button => button.textContent === "Measure selected scenes").click();
  });
  await until(() => evaluate(() => {
    const current = document.querySelector("dialog[open]");
    const warning = current.querySelector("[data-error=true]");
    if (warning) throw new Error(warning.textContent);
    return current.textContent.includes("Measured stored text");
  }), "real layout measurements");
  const cases = await evaluate(() => {
    const select = [...document.querySelectorAll("dialog[open] select")].find(item => item.value === "over");
    select.value = "all";
    select.dispatchEvent(new Event("change"));
    return document.querySelector("dialog[open] table").textContent;
  });
  assert.match(cases, /Content \/ box/);
  assert.match(cases, /\d+ \/ \d+/);
  await evaluate(() => {
    document.querySelector("dialog").close();
    document.querySelector("#inspect-tool").click();
  });
  assert.match(await evaluate(() => document.querySelector("dialog[open]").textContent), /Plural examples/);
  await evaluate(() => {
    document.querySelector("dialog").close();
    document.querySelector("#pass-tool").click();
    const form = document.querySelector("dialog[open] form");
    const [name, reviewer] = form.querySelectorAll("input");
    name.value = "Arabic review";
    reviewer.value = "Editor";
    form.requestSubmit();
    const record = document.querySelector("dialog .pass-row");
    record.querySelector("select").value = "layout";
    record.querySelector("input").value = "Review the count panel";
    record.requestSubmit();
  });
  assert.match(await evaluate(() => document.querySelector("dialog").textContent), /Layout concern/);
  await evaluate(() => {
    document.querySelector("dialog").close();
    document.querySelector("#release-tool").click();
  });
  assert.match(await evaluate(() => document.querySelector("dialog[open]").textContent), /Blocks catalog export \(12\)/);
  console.log("TileLingo · shared proof link, provider comparison, measured scenes, Arabic branches, review pass and release readiness passed.");
} finally {
  page?.close();
  browser.kill();
  await stopped;
  server.closeAllConnections();
  server.close();
  await rm(directory, { recursive: true, force: true, maxRetries: 8 });
}


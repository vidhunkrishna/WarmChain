import { JSDOM } from "jsdom";
import { server } from "../backend/server.js";
import { sqlite } from "../backend/services/sqlite.js";
import { once } from "node:events";
import { setTimeout as sleep } from "node:timers/promises";
import assert from "node:assert/strict";
const db = sqlite(":memory:");
const app = server(db, true).listen(0, "127.0.0.1");
await once(app, "listening");
const url = "http://127.0.0.1:" + app.address().port;
const html = await (await fetch(url)).text();
const { window } = new JSDOM(html, { url, pretendToBeVisual: true });
for (const k of [
  "window",
  "document",
  "MutationObserver",
  "Event",
  "FormData",
  "HTMLElement",
  "HTMLInputElement",
  "Node",
  "location",
])
  globalThis[k] = window[k];
window.scrollTo = () => {};
window.confirm = () => true;
const request = globalThis.fetch;
globalThis.fetch = (path, opts) => request(new URL(path, url), opts);
const errors = [];
const orig = console.error;
console.error = (...args) => {
  errors.push(args);
  orig(...args);
};
const text = () => document.body.textContent;
async function until(fn) {
  for (let i = 0; i < 150; i++) {
    if (fn() && !document.querySelector(".progress")) return;
    await sleep(20);
  }
  throw Error("DOM condition failed " + text().slice(0, 700));
}
async function click(name, idx = 0) {
  const buttons = [...document.querySelectorAll("button")].filter(
    (x) =>
      x.textContent.trim() === name || x.getAttribute("aria-label") === name,
  );
  assert.ok(buttons[idx], name);
  buttons[idx].click();
  await sleep(40);
  await until(() => true);
  assert.ok(
    !document.querySelector("[role=alert]"),
    name + " " + document.querySelector("[role=alert]")?.textContent,
  );
  console.log("OK", name);
}
try {
  await import(
    "../frontend/dist" + document.querySelector("script").getAttribute("src")
  );
  await until(() => text().includes("288"));
  await click("Open planner");
  await click("Generate plan");
  await click("Close");
  assert.ok(text().includes("10 blocked items"));
  await click("Reopen");
  await click("Shelters");
  document.querySelector("input[name=blankets]").value = "2";
  await click("Apply & replan");
  assert.ok(text().includes("8 excess claimed"));
  await click("Reset scenario");
  await click("Concurrency Lab");
  await click("Run race");
  await until(() => text().includes("1 won"));
  assert.ok(text().includes("9 conflicts"));
  await click("Retry winning key");
  assert.ok(text().includes("Replayed existing claim"));
  await click("Volunteers");
  await click("Cancel");
  await click("Claim");
  await click("Complete");
  await click("Collection centres");
  await click("Close centre");
  await click("Reopen centre");
  await click("System details");
  await click("Overview");
  const node = document.querySelector(".source");
  node.click();
  await until(() => text().includes("Clear filter"));
  await click("Clear filter");
  assert.equal(errors.length, 0);
  assert.ok((await db.read()).plan.inventory.balanced);
  console.log("DOM integration passed");
} finally {
  window.close();
  app.close();
  db.close();
}

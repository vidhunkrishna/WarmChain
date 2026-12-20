import { createServer } from "vite";
import { renderToStaticMarkup } from "react-dom/server";
import React from "react";
import assert from "node:assert/strict";
import { once } from "node:events";
import { server } from "../backend/server.js";
import { sqlite } from "../backend/services/sqlite.js";
import { fileURLToPath } from "node:url";
const root = fileURLToPath(new URL(".", import.meta.url));
const store = sqlite(":memory:");
const local = server(store, true).listen(0, "127.0.0.1");
await once(local, "listening");
const url = "http://127.0.0.1:" + local.address().port;
const vite = await createServer({
  root,
  server: { middlewareMode: true, hmr: false, watch: null },
  appType: "custom",
});
try {
  const html = await (await fetch(url)).text();
  const assets = [...html.matchAll(/(?:href|src)="(\/assets\/[^"]+)"/g)].map(
    (m) => m[1],
  );
  assert.equal(assets.length, 2);
  for (const path of assets)
    assert.equal((await fetch(url + path)).status, 200);
  const { App } = await vite.ssrLoadModule("/src/main.jsx");
  const errors = [];
  const original = console.error;
  console.error = (...args) => {
    errors.push(args);
    original(...args);
  };
  for (let pass = 0; pass < 2; pass++) {
    if (pass === 1)
      assert.equal(
        (
          await fetch(url + "/api/centres/C1", {
            method: "PATCH",
            body: JSON.stringify({ revision: 1, active: false }),
          })
        ).status,
        200,
      );
    const initialData = await (await fetch(url + "/api/scenario")).json();
    for (const [initialPage, heading] of [
      "Relief overview",
      "Collection centres",
      "Adjust requirements",
      "Allocation decisions",
      "Delivery commitments",
      "Run race",
      "Planning.",
    ].entries()) {
      const markup = renderToStaticMarkup(
        React.createElement(App, { initialPage, initialData }),
      );
      assert.ok(markup.includes(heading), heading);
      assert.ok(markup.includes("SQLite preview"));
      if (pass === 1) assert.match(markup, /10 blocked items/);
    }
  }
  assert.equal(errors.length, 0);
  console.log(
    "PASS: built assets over HTTP and all seven views rendered before and after disruption.",
  );
} finally {
  await vite.close();
  local.close();
  store.close();
}

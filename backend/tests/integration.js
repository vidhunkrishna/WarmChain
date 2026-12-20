import { server } from "../server.js";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

let api,
  dir,
  store,
  url = "http://127.0.0.1:3000/api";
if (!process.argv.includes("--live")) {
  const { sqlite } = await import("../services/sqlite.js");
  dir = mkdtempSync(join(tmpdir(), "warmchain-"));
  store = sqlite(join(dir, "test.db"));
  api = server(store).listen(0, "127.0.0.1");
  await once(api, "listening");
  url = "http://127.0.0.1:" + api.address().port + "/api";
}
async function call(path, body, method = body ? "POST" : "GET") {
  const res = await fetch(url + path, {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  return { status: res.status, ...(await res.json()) };
}
try {
  const { state: s, storage } = await call("/scenario");
  if (!api)
    assert.equal(
      storage,
      "DynamoDB Local",
      "Live test requires the local DynamoDB backend",
    );
  const a = s.plan.assignments[0];
  assert.ok(a, "Need an assigned available bundle");
  const payloads = Array.from({ length: 10 }, (_, i) => ({
    claimId: randomUUID(),
    bundleId: a.bundleId,
    shelterId: a.shelterId,
    volunteerId: s.volunteers[i % 6].id,
    revision: s.revision,
    epoch: s.epoch,
  }));
  const results = await Promise.all(payloads.map((p) => call("/claims", p)));
  console.log(
    storage,
    a.bundleId,
    results.map((r) => r.status),
  );
  const index = results.findIndex((r) => r.status === 201);
  assert.equal(results.filter((r) => r.status === 201).length, 1);
  assert.equal(
    results.filter((r) => r.status === 409 && r.error.code === "taken").length,
    9,
  );
  const replay = await call("/claims", payloads[index]);
  assert.equal(replay.status, 200);
  assert.ok(replay.replay);
  const { state: after } = await call("/scenario");
  assert.equal(after.revision, s.revision + 1);
  assert.equal(
    after.plan.commitments.filter((c) => c.bundleId === a.bundleId).length,
    1,
  );
  assert.ok(
    after.plan.inventory.balanced && after.plan.inventory.available >= 0,
  );
  assert.equal((await call("/plans", { revision: s.revision })).status, 409);
  const cancel = await call("/claims/" + payloads[index].claimId + "/cancel", {
    revision: after.revision,
  });
  assert.equal(cancel.status, 200);
  assert.deepEqual(cancel.state.plan.inventory, s.plan.inventory);
  if (api) {
    const closed = await call(
      "/centres/C1",
      { revision: cancel.state.revision, active: false },
      "PATCH",
    );
    assert.equal(closed.state.plan.metrics.blocked, 10);
    const drop = await call(
      "/shelters/S1",
      { revision: closed.state.revision, blankets: 0 },
      "PATCH",
    );
    assert.equal(drop.state.plan.metrics.excess, 10);
    const done = await call("/claims/seed-2/complete", {
      revision: drop.state.revision,
    });
    assert.equal(done.claim.status, "delivered");
    assert.equal(
      (await call("/scenario/reset", { revision: done.state.revision })).state
        .epoch,
      2,
    );
  }
  console.log(
    "PASS: race, persisted winner, duplicate retry, stale revision, cancellation and balance.",
  );
} finally {
  if (api) {
    api.close();
    store.close();
    rmSync(dir, { recursive: true, force: true });
  }
}

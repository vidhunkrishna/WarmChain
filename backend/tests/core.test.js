import test from "node:test";
import assert from "node:assert/strict";
import { seed } from "../data/seed.js";
import { plan } from "../services/planner.js";
import { transition, transact } from "../services/scenario.js";
import { handle } from "../api.js";
const change = (s, action, id, data = {}) =>
  transition(s, action, id, { revision: s.revision, ...data }).state;
const request = (s) => ({
  revision: s.revision,
  epoch: s.epoch,
  claimId: "job",
  volunteerId: "V1",
  bundleId: s.plan.assignments[0].bundleId,
  shelterId: s.plan.assignments[0].shelterId,
});
const fixture = () => {
  let s = seed();
  s.claims = [];
  s.bundles = s.bundles.slice(0, 2);
  s.shelters = [{ ...s.shelters[0], blankets: 10, jackets: 0 }];
  return s;
};
test("whole bundles cover compatible demand exactly", () => {
  const p = plan(fixture());
  assert.equal(p.metrics.unmet, 0);
  assert.deepEqual(
    p.assignments.map((a) => a.bundleId),
    ["B-001"],
  );
});
test("scarcity and incompatible types are reported", () => {
  const s = fixture();
  s.shelters[0].blankets = 30;
  assert.equal(plan(s).metrics.unmet, 20);
  s.bundles.shift();
  assert.equal(plan(s).metrics.unmet, 30);
});
test("closed centre cannot allocate", () => {
  const s = fixture();
  s.centres[0].active = false;
  assert.equal(plan(s).assignments.length, 0);
  assert.equal(plan(s).inventory.unavailable, 18);
});
test("no connection cannot allocate", () => {
  const s = fixture();
  delete s.centres[0].costs.S1;
  assert.equal(plan(s).assignments.length, 0);
});
test("priority precedes cost and prior assignment", () => {
  const s = fixture();
  s.shelters.unshift({ ...s.shelters[0], id: "S2", urgency: "Low" });
  s.centres[0].costs.S2 = 5;
  assert.equal(
    plan(s, [{ bundleId: "B-001", shelterId: "S2" }]).assignments[0].shelterId,
    "S1",
  );
});
test("stable route can outweigh ₹10 but not ₹20", () => {
  const s = fixture();
  s.bundles.push({ ...s.bundles[0], id: "B-013", centreId: "C2" });
  const prev = [{ bundleId: "B-013", shelterId: "S1" }];
  assert.equal(plan(s).assignments[0].bundleId, "B-001");
  assert.equal(plan(s, prev).assignments[0].bundleId, "B-013");
  s.centres[1].costs.S1 = 100;
  assert.equal(plan(s, prev).assignments[0].bundleId, "B-001");
});
test("deterministic with no input mutation", () => {
  const s = seed(),
    copy = structuredClone(s);
  assert.deepEqual(plan(s), plan(s));
  assert.deepEqual(s, copy);
  assert.equal(s.plan.metrics.unmet, 70);
});
test("preserves commitments, blocks completion and allows recovery", () => {
  let s = change(seed(), "centre", "C1", { active: false });
  assert.equal(s.plan.metrics.blocked, 10);
  assert.equal(s.comparison.preserved.length, 2);
  assert.equal(
    s.plan.commitments.find((c) => c.id === "seed-1").shelterId,
    "S1",
  );
  assert.throws(() => change(s, "complete", "seed-1"), { code: "blocked" });
  assert.ok(s.comparison.changes.length > 0);
  s = change(s, "centre", "C1", { active: true });
  assert.equal(s.plan.metrics.blocked, 0);
  assert.equal(s.plan.inventory.balanced, true);
});
test("reduction flags excess, increase leaves a real shortage, urgency editable", () => {
  let s = change(seed(), "shelter", "S1", { blankets: 2, urgency: "Low" });
  assert.equal(s.plan.metrics.excess, 8);
  assert.equal(
    s.plan.rows.find((r) => r.id === "S1" && r.type === "blankets").allocated,
    0,
  );
  s = change(s, "shelter", "S1", { blankets: 500, urgency: "High" });
  assert.ok(s.plan.metrics.highUnmet >= 200);
  assert.equal(s.plan.metrics.excess, 0);
});
test("duplicate claims replay even after cancellation and changed payloads conflict", () => {
  const s = seed(),
    body = request(s),
    next = change(s, "claim", null, body);
  const cancelled = change(next, "cancel", "job");
  const retry = transition(cancelled, "claim", null, body);
  assert.ok(retry.replay);
  assert.equal(retry.claim.status, "cancelled");
  assert.throws(
    () => transition(cancelled, "claim", null, { ...body, volunteerId: "V2" }),
    { code: "key_reuse" },
  );
});
test("delivery, cancellation and conservation", () => {
  let s = change(seed(), "complete", "seed-1");
  assert.equal(s.plan.inventory.delivered, 24);
  assert.throws(() => change(s, "cancel", "seed-1"), { status: 409 });
  s = change(s, "cancel", "seed-2");
  assert.equal(s.plan.inventory.claimed, 10);
  assert.equal(s.plan.inventory.balanced, true);
  assert.equal(s.plan.inventory.total, 288);
});
test("stale plans and pre-reset claims cannot overwrite state", () => {
  const s = seed(),
    next = change(s, "reset");
  assert.throws(() => change(next, "plan", null, { revision: 1 }), {
    code: "stale_revision",
  });
  assert.throws(() => change(next, "claim", null, request(s)), {
    code: "reset",
  });
});
test("wrong destination and invalid edits rejected", () => {
  const s = seed();
  assert.throws(
    () => change(s, "claim", null, { ...request(s), shelterId: "S5" }),
    { status: 409 },
  );
  assert.throws(() => change(s, "shelter", "S1", { jackets: -1 }), {
    status: 400,
  });
  assert.throws(() => change(s, "centre", "C1", { active: 1 }), {
    status: 400,
  });
});
test("ten overlapping writes read same revision, losers reload and revalidate", async () => {
  let s = seed(),
    reads = 0,
    writes = 0;
  const body = request(s);
  const store = {
    async read() {
      reads++;
      return s;
    },
    async write(next, rev) {
      writes++;
      if (s.revision !== rev) return false;
      s = next;
      return true;
    },
  };
  const results = await Promise.allSettled(
    Array.from({ length: 10 }, (_, i) =>
      transact(store, "claim", null, { ...body, claimId: "key" + i }),
    ),
  );
  assert.equal(results.filter((r) => r.status === "fulfilled").length, 1);
  assert.equal(results.filter((r) => r.reason?.code === "taken").length, 9);
  assert.equal(writes, 10);
  assert.equal(reads, 19);
  assert.equal(s.revision, 2);
});
test("CORS, error envelopes and malformed input", async () => {
  const event = {
    path: "/api/plans",
    httpMethod: "POST",
    body: "{",
    headers: { origin: "http://localhost:5173" },
  };
  const result = await handle(event, {});
  assert.equal(result.statusCode, 400);
  assert.equal(JSON.parse(result.body).error.code, "invalid_input");
  assert.equal(
    result.headers["Access-Control-Allow-Origin"],
    event.headers.origin,
  );
  assert.equal(
    (await handle({ ...event, httpMethod: "OPTIONS" }, {})).statusCode,
    204,
  );
});
test("inventory and allocation invariants across 100 disruptions", () => {
  let s = seed();
  for (let i = 0; i < 100; i++) {
    s =
      i % 3 === 0
        ? change(s, "centre", "C" + (1 + ((i % 5) % 3)), {
            active: i % 2 === 0,
          })
        : change(s, "shelter", "S" + ((i % 5) + 1), { jackets: 100 + i });
    assert.ok(s.plan.inventory.balanced);
    const ids = [...s.plan.commitments, ...s.plan.assignments].map(
      (c) => c.bundleId,
    );
    assert.equal(ids.length, new Set(ids).size);
    for (const r of s.plan.rows)
      assert.ok(r.allocated <= Math.max(0, r.outstanding - r.claimed));
  }
});

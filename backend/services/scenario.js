import { plan, compare, types, priorities } from "./planner.js";
import { seed } from "../data/seed.js";

export function check(
  condition,
  message,
  status = 400,
  code = "invalid_input",
) {
  if (!condition) throw Object.assign(new Error(message), { status, code });
}
function conflict(ok, message, code = "conflict") {
  check(ok, message, 409, code);
}
function lookup(list, id) {
  const entry = list.find((x) => x.id === id);
  check(entry, "Unknown record", 404, "not_found");
  return entry;
}
const identifier = (x) =>
  typeof x === "string" && /^[A-Za-z0-9_-]{1,64}$/.test(x);
export function transition(current, action, id, body) {
  const fields = {
    claim: ["claimId", "bundleId", "shelterId", "volunteerId", "epoch"],
    centre: ["active"],
    shelter: [...types, "urgency"],
    plan: [],
    cancel: [],
    complete: [],
    reset: [],
  }[action];
  check(
    Object.keys(body).every((k) => k === "revision" || fields.includes(k)),
    "Unexpected field",
  );
  check(
    Number.isSafeInteger(body.revision) && body.revision > 0,
    "Provide a positive revision",
  );
  const { claimId, bundleId, shelterId, volunteerId, epoch } = body;
  if (action === "claim") {
    check(
      [claimId, bundleId, shelterId, volunteerId].every(identifier) &&
        Number.isSafeInteger(epoch),
      "Invalid claim fields",
    );
    conflict(epoch === current.epoch, "The scenario has been reset", "reset");
    const existing = current.claims.find((c) => c.id === claimId);
    if (existing) {
      conflict(
        existing.bundleId === bundleId &&
          existing.shelterId === shelterId &&
          existing.volunteerId === volunteerId,
        "Claim ID used with different details",
        "key_reuse",
      );
      return { state: current, claim: existing, replay: true };
    }
    conflict(
      !current.claims.some(
        (c) => c.bundleId === bundleId && c.status !== "cancelled",
      ),
      "Bundle already taken",
      "taken",
    );
  }
  conflict(
    body.revision === current.revision,
    "Scenario changed. Review the latest plan.",
    "stale_revision",
  );
  const s = structuredClone(current);
  s.revision++;
  let why = "Regenerated plan with ₹15 route preference",
    claim;
  if (action === "reset") {
    const state = seed(s.revision, s.epoch + 1);
    state.events[0].why = "Reset demo to the original winter scenario";
    return { state };
  }
  if (action === "claim") {
    const b = lookup(s.bundles, bundleId),
      h = lookup(s.shelters, shelterId),
      v = lookup(s.volunteers, volunteerId);
    const centre = lookup(s.centres, b.centreId);
    conflict(
      centre.active && centre.costs[shelterId] != null,
      "Route unavailable",
    );
    conflict(
      s.plan.assignments.some(
        (a) => a.bundleId === bundleId && a.shelterId === shelterId,
      ),
      "Assignment changed",
    );
    const reserved = s.claims
      .filter((c) => c.status !== "cancelled" && c.shelterId === shelterId)
      .map((c) => lookup(s.bundles, c.bundleId))
      .filter((x) => x.type === b.type)
      .reduce((n, x) => n + x.quantity, 0);
    conflict(reserved + b.quantity <= h[b.type], "Demand already covered");
    claim = {
      id: claimId,
      bundleId,
      shelterId,
      volunteerId,
      epoch,
      status: "claimed",
    };
    s.claims.push(claim);
    why = v.name + " claimed " + bundleId + " for " + h.name;
  }
  if (action === "cancel" || action === "complete") {
    claim = lookup(s.claims, id);
    conflict(claim.status === "claimed", "Claim already closed");
    if (action === "complete")
      conflict(
        !s.plan.commitments.find((c) => c.id === id).blocked,
        "Route blocked. Restore it or cancel the claim.",
        "blocked",
      );
    claim.status = action === "complete" ? "delivered" : "cancelled";
    why =
      lookup(s.volunteers, claim.volunteerId).name +
      " " +
      claim.status +
      " " +
      claim.bundleId +
      " for " +
      lookup(s.shelters, claim.shelterId).name;
  }
  if (action === "centre") {
    const c = lookup(s.centres, id);
    check(typeof body.active === "boolean", "active must be boolean");
    c.active = body.active;
    why =
      c.name +
      (c.active
        ? " reopened. Stock returned to planning."
        : " closed. Unclaimed stock withdrawn.");
  }
  if (action === "shelter") {
    const h = lookup(s.shelters, id);
    const changes = [];
    for (const k of fields.filter((k) => Object.hasOwn(body, k))) {
      check(
        k === "urgency"
          ? priorities.includes(body[k])
          : Number.isInteger(body[k]) && body[k] >= 0 && body[k] <= 9999,
        "Use High, Medium or Low and whole units from 0 to 9999",
      );
      if (h[k] !== body[k]) changes.push(k + " " + h[k] + " → " + body[k]);
      h[k] = body[k];
    }
    check(changes.length, "Change at least one requirement or urgency");
    why = h.name + " · " + changes.join(", ");
  }
  s.plan = plan(s, current.plan.assignments);
  s.comparison = compare(current.plan, s.plan, why);
  s.events = [
    { revision: s.revision, why, at: new Date().toISOString() },
    ...s.events,
  ].slice(0, 20);
  check(
    Buffer.byteLength(JSON.stringify(s)) < 320000,
    "Demo storage full. Reset the scenario.",
    507,
    "full",
  );
  return { state: s, claim };
}

export async function transact(store, action, id, body) {
  for (let attempt = 0; attempt < 4; attempt++) {
    const current = await store.read();
    check(current, "Run the database seed first", 503, "unseeded");
    const result = transition(current, action, id, body);
    if (result.replay || (await store.write(result.state, current.revision)))
      return result;
    // A lost CAS always goes back through a strongly consistent read and all checks.
  }
  conflict(false, "Write contention. Refresh and try again.", "busy");
}

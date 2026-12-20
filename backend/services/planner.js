export const types = ["blankets", "jackets"];
export const priorities = ["High", "Medium", "Low"];
const byId = (a, b) => (a.id < b.id ? -1 : Number(a.id > b.id));
const sum = (list) => list.reduce((a, b) => a + b, 0);

export function plan(s, previous = []) {
  const centres = new Map(s.centres.map((c) => [c.id, c]));
  const bundles = new Map(s.bundles.map((b) => [b.id, b]));
  const previousTarget = new Map(
    previous.map((a) => [a.bundleId, a.shelterId]),
  );
  const commitments = s.claims
    .filter((c) => c.status !== "cancelled")
    .map((c) => {
      const b = bundles.get(c.bundleId);
      const centre = centres.get(b.centreId);
      const blocked =
        c.status === "claimed" &&
        (!centre.active || centre.costs[c.shelterId] == null);
      return {
        ...c,
        blocked,
        quantity: b.quantity,
        type: b.type,
        centreId: b.centreId,
        cost:
          c.status === "claimed" && !blocked ? centre.costs[c.shelterId] : 0,
      };
    });
  const used = new Set(commitments.map((c) => c.bundleId));
  const inventory = {
    total: 0,
    available: 0,
    unavailable: 0,
    claimed: 0,
    delivered: 0,
  };
  for (const b of s.bundles) {
    inventory.total += b.quantity;
    if (!used.has(b.id))
      inventory[centres.get(b.centreId).active ? "available" : "unavailable"] +=
        b.quantity;
  }
  for (const c of commitments) inventory[c.status] += c.quantity;
  inventory.balanced =
    inventory.total ===
      inventory.available +
        inventory.unavailable +
        inventory.claimed +
        inventory.delivered && used.size === commitments.length;
  const rows = s.shelters.flatMap((h) =>
    types.map((type) => {
      const group = commitments.filter(
        (c) => c.shelterId === h.id && c.type === type,
      );
      const count = (f) => sum(group.filter(f).map((c) => c.quantity));
      const demand = h[type],
        delivered = count((c) => c.status === "delivered"),
        claimed = count((c) => c.status === "claimed");
      const blocked = count((c) => c.blocked);
      const outstanding = Math.max(0, demand - delivered);
      return {
        id: h.id,
        type,
        urgency: h.urgency,
        demand,
        delivered,
        claimed,
        blocked,
        outstanding,
        excess: Math.max(0, claimed - outstanding),
        deliveredSurplus: Math.max(0, delivered - demand),
        allocated: 0,
        open: Math.max(0, outstanding - claimed),
      };
    }),
  );
  rows.sort(
    (a, b) =>
      priorities.indexOf(a.urgency) - priorities.indexOf(b.urgency) ||
      b.open - a.open ||
      byId(a, b) ||
      types.indexOf(a.type) - types.indexOf(b.type),
  );
  const assignments = [];
  for (const row of rows) {
    // A blocked delivery still owns its reservation until explicitly cancelled.
    const candidates = s.bundles
      .filter((b) => !used.has(b.id) && b.type === row.type)
      .map((b) => ({ ...b, centre: centres.get(b.centreId) }))
      .filter((b) => b.centre.active && b.centre.costs[row.id] != null)
      .map((b) => {
        const cost = b.centre.costs[row.id],
          kept = previousTarget.get(b.id) === row.id;
        return { ...b, cost, kept, score: cost - (kept ? 15 : 0) };
      })
      .sort(
        (a, b) => a.score - b.score || b.quantity - a.quantity || byId(a, b),
      );
    for (const b of candidates) {
      if (b.quantity > row.open) continue;
      assignments.push({
        bundleId: b.id,
        shelterId: row.id,
        cost: b.cost,
        reason:
          row.urgency +
          " urgency · " +
          row.open +
          " " +
          row.type +
          " open. Eligible trip ₹" +
          b.cost +
          (b.kept
            ? " with ₹15 preference for the prior route."
            : " ranked by adjusted trip cost."),
      });
      row.open -= b.quantity;
      row.allocated += b.quantity;
      used.add(b.id);
    }
    row.unmet = Math.max(
      0,
      row.outstanding - row.claimed + row.blocked - row.allocated,
    );
  }
  const total = (field) => sum(rows.map((r) => r[field]));
  return {
    assignments,
    rows,
    commitments,
    inventory,
    metrics: {
      cost: sum([...assignments, ...commitments].map((c) => c.cost)),
      demand: total("demand"),
      outstanding: total("outstanding"),
      unmet: total("unmet"),
      allocated: total("allocated"),
      highUnmet: sum(
        rows.filter((r) => r.urgency === "High").map((r) => r.unmet),
      ),
      blocked: total("blocked"),
      excess: total("excess"),
      deliveredSurplus: total("deliveredSurplus"),
    },
  };
}

export function compare(before, after, why) {
  const targets = (p) =>
    new Map(p.assignments.map((a) => [a.bundleId, a.shelterId]));
  const from = targets(before),
    to = targets(after);
  const changes = [...new Set([...from.keys(), ...to.keys()])]
    .filter((id) => from.get(id) !== to.get(id))
    .map((id) => ({ id, from: from.get(id) ?? null, to: to.get(id) ?? null }));
  const preserved = after.commitments
    .filter(
      (c) =>
        c.status === "claimed" &&
        !c.blocked &&
        before.commitments.some(
          (old) => old.id === c.id && old.shelterId === c.shelterId,
        ),
    )
    .map((c) => c.id);
  return {
    why,
    before: before.metrics,
    after: after.metrics,
    changes,
    preserved,
  };
}

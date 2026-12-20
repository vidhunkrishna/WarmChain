export const items = ["blankets", "jackets"];
export const sum = (list, key) => list.reduce((acc, x) => acc + x[key], 0);
export const get = (list, id) => list.find((x) => x.id === id);
export const money = (n) => "₹" + n.toLocaleString("en-IN");
export function routes(s) {
  return [
    ...s.plan.assignments,
    ...s.plan.commitments.filter((c) => c.status === "claimed"),
  ].map((a) => {
    const b = get(s.bundles, a.bundleId);
    return {
      ...a,
      ...b,
      from: get(s.centres, b.centreId).name,
      to: get(s.shelters, a.shelterId).name,
    };
  });
}
export function payload(s, a, volunteerId) {
  return {
    revision: s.revision,
    epoch: s.epoch,
    bundleId: a.bundleId,
    shelterId: a.shelterId,
    claimId: crypto.randomUUID(),
    volunteerId,
  };
}
export async function api(path, body, method = body ? "POST" : "GET") {
  const r = await fetch((import.meta.env.VITE_API_URL || "") + "/api/" + path, {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  let data;
  try {
    data = await r.json();
  } catch {
    throw Error("Cannot read API response. Is the backend running?");
  }
  if (!r.ok)
    throw Object.assign(Error(data.error?.message || "API unavailable"), {
      status: r.status,
      code: data.error?.code,
    });
  return { ...data, status: r.status };
}

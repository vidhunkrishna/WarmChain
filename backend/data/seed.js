import { plan } from "../services/planner.js";

export function seed(revision = 1, epoch = 1) {
  const centres = [
    {
      id: "C1",
      name: "North Depot",
      active: true,
      costs: { S1: 80, S2: 120, S3: 150, S5: 190 },
    },
    {
      id: "C2",
      name: "Central Hub",
      active: true,
      costs: { S1: 90, S2: 95, S3: 85, S4: 115 },
    },
    {
      id: "C3",
      name: "South Depot",
      active: true,
      costs: { S2: 130, S3: 95, S4: 70, S5: 85 },
    },
  ];
  const shelters = [
    ["Pine Haven", "High", 52, 38],
    ["River House", "Medium", 42, 26],
    ["Cedar Lodge", "High", 48, 46],
    ["Valley Rest", "Medium", 34, 28],
    ["Oak House", "Low", 20, 24],
  ].map(([name, urgency, blankets, jackets], i) => ({
    id: "S" + (i + 1),
    name,
    urgency,
    blankets,
    jackets,
  }));
  const volunteers = ["Asha", "Kabir", "Mira", "Ravi", "Leena", "Arun"].map(
    (name, i) => ({ id: "V" + (i + 1), name }),
  );
  const bundles = Array.from({ length: 36 }, (_, i) => ({
    id: "B-" + String(i + 1).padStart(3, "0"),
    centreId: centres[Math.floor(i / 12)].id,
    type: i % 2 ? "jackets" : "blankets",
    quantity: [10, 8, 6, 10, 8, 6, 10, 6, 8, 8, 6, 10][i % 12],
  }));
  const claims = [
    ["B-001", "S1"],
    ["B-014", "S3"],
    ["B-025", "S4"],
    ["B-002", "S2"],
    ["B-027", "S5"],
  ].map(([bundleId, shelterId], i) => ({
    id: "seed-" + (i + 1),
    bundleId,
    shelterId,
    volunteerId: volunteers[i].id,
    epoch,
    status: i < 3 ? "claimed" : "delivered",
  }));
  const state = {
    revision,
    epoch,
    centres,
    shelters,
    volunteers,
    bundles,
    claims,
    events: [
      {
        revision,
        why: "Loaded 36 bundles, 3 commitments and 2 deliveries",
        at: null,
      },
    ],
  };
  state.plan = plan(state);
  return state;
}

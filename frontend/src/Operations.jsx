import React, { useState } from "react";
import {
  Warehouse,
  FlaskConical,
  TriangleAlert,
  Truck,
  Boxes,
  Wallet,
} from "lucide-react";
import { api, payload, get, money, sum, routes, items } from "./data";
import {
  Card,
  Network,
  Badge,
  Comparison,
  Empty,
  KPIs,
  Events,
  Inventory,
} from "./Dashboard";

function Table({ labels, rows }) {
  return rows.length ? (
    <div className="scroll">
      <table>
        <thead>
          <tr>
            {labels.map((l) => (
              <th key={l}>{l}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i}>
              {r.map((cell, j) => (
                <td key={j}>{cell}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  ) : (
    <Empty>No matching records.</Empty>
  );
}
export function Centres({ s, mutate }) {
  return (
    <>
      <div className="centres">
        {s.centres.map((c) => {
          const stock = s.bundles.filter((b) => b.centreId === c.id);
          const unclaimed = stock.filter(
            (b) => !s.plan.commitments.some((a) => a.bundleId === b.id),
          );
          return (
            <Card
              key={c.id}
              title={c.name}
              action={<Badge value={c.active ? "Open" : "Closed"} />}
            >
              <div className="p-5 space-y-3">
                <div className="flex gap-2 items-center">
                  <Warehouse size={18} />
                  <b>{sum(unclaimed, "quantity")} unclaimed items</b>
                </div>
                <p className="muted">
                  {items
                    .map(
                      (t) =>
                        sum(
                          unclaimed.filter((b) => b.type === t),
                          "quantity",
                        ) +
                        " " +
                        t,
                    )
                    .join(" · ")}
                </p>
                <button
                  className="secondary"
                  onClick={() =>
                    mutate("centres/" + c.id, { active: !c.active }, "PATCH")
                  }
                >
                  {c.active ? "Close centre" : "Reopen centre"}
                </button>
                <details>
                  <summary>Inspect {stock.length} bundles</summary>
                  {stock.map((b) => {
                    const a = s.plan.commitments.find(
                      (x) => x.bundleId === b.id,
                    );
                    return (
                      <div key={b.id}>
                        {b.id} · {b.quantity} {b.type} ·{" "}
                        {a?.blocked
                          ? "blocked"
                          : a?.status || (c.active ? "available" : "held")}
                      </div>
                    );
                  })}
                </details>
                <details>
                  <summary>Eligible trips</summary>
                  {Object.entries(c.costs).map(([id, cost]) => (
                    <div key={id}>
                      {get(s.shelters, id).name} · {money(cost)}
                    </div>
                  ))}
                </details>
              </div>
            </Card>
          );
        })}
      </div>
      <Comparison s={s} />
      <Inventory s={s} />
    </>
  );
}

function EditShelter({ s, mutate }) {
  const [id, set] = useState(s.shelters[0].id);
  const h = get(s.shelters, id);
  return (
    <form
      className="edit"
      key={id + "-" + s.revision}
      onSubmit={(e) => {
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        mutate(
          "shelters/" + id,
          {
            urgency: data.get("urgency"),
            blankets: Number(data.get("blankets")),
            jackets: Number(data.get("jackets")),
          },
          "PATCH",
        );
      }}
    >
      <label>
        Shelter
        <select value={id} onChange={(e) => set(e.target.value)}>
          {s.shelters.map((x) => (
            <option key={x.id} value={x.id}>
              {x.name}
            </option>
          ))}
        </select>
      </label>
      {items.map((k) => (
        <label key={k}>
          {k}
          <input
            type="number"
            min="0"
            max="9999"
            required
            name={k}
            defaultValue={h[k]}
          />
        </label>
      ))}
      <label>
        Urgency
        <select name="urgency" defaultValue={h.urgency}>
          {["High", "Medium", "Low"].map((x) => (
            <option key={x}>{x}</option>
          ))}
        </select>
      </label>
      <button className="primary">Apply & replan</button>
    </form>
  );
}
function Requirements({ s, short = false }) {
  return (
    <Card
      title={short ? "Prioritised shortages" : "Shelter requirements"}
      action={<span className="muted">Items</span>}
    >
      <Table
        labels={[
          "Shelter",
          "Urgency",
          "Item",
          "Demand",
          "Delivered",
          "Claimed",
          "Planned",
          "Unmet",
          "Exceptions",
        ]}
        rows={s.plan.rows
          .filter((r) => !short || r.unmet)
          .map((r) => [
            <b>{get(s.shelters, r.id).name}</b>,
            <Badge value={r.urgency} />,
            r.type,
            r.demand,
            r.delivered,
            r.claimed,
            r.allocated,
            <b className={r.unmet ? "bad" : ""}>{r.unmet}</b>,
            [
              r.excess && r.excess + " excess claimed",
              r.blocked && r.blocked + " blocked",
              r.deliveredSurplus && r.deliveredSurplus + " delivered surplus",
            ]
              .filter(Boolean)
              .join(" · ") || "—",
          ])}
      />
    </Card>
  );
}
export function Shelters(props) {
  return (
    <>
      <Card title="Adjust requirements">
        <EditShelter {...props} />
      </Card>
      <Requirements {...props} />
      <Comparison {...props} />
    </>
  );
}

function Assigned({ s, claim }) {
  const [kind, filter] = useState("all");
  return (
    <Card
      title={claim ? "Available assignments" : "Allocation decisions"}
      action={
        <select
          aria-label="Filter assignments"
          value={kind}
          onChange={(e) => filter(e.target.value)}
        >
          <option value="all">All items</option>
          {items.map((t) => (
            <option key={t}>{t}</option>
          ))}
        </select>
      }
    >
      <Table
        labels={[
          "Bundle",
          "Contents",
          "Collection",
          "Destination",
          "Cost",
          claim ? "Action" : "Why assigned",
        ]}
        rows={routes(s)
          .filter((a) => !a.status && (kind === "all" || a.type === kind))
          .map((a) => [
            <b>{a.id}</b>,
            a.quantity + " " + a.type,
            a.from,
            a.to,
            money(a.cost),
            claim ? (
              <button
                className="secondary"
                aria-label={"Claim " + a.id}
                onClick={() => claim(a)}
              >
                Claim
              </button>
            ) : (
              <p className="reason">{a.reason}</p>
            ),
          ])}
      />
    </Card>
  );
}
export function Planner(props) {
  const { s, mutate } = props,
    m = s.plan.metrics;
  return (
    <>
      <KPIs
        stats={[
          [
            Boxes,
            "Planned items",
            m.allocated,
            s.plan.assignments.length + " available trips",
            "blue",
          ],
          [
            Truck,
            "Claimed items",
            s.plan.inventory.claimed,
            m.blocked + " blocked",
            "green",
          ],
          [
            TriangleAlert,
            "Unmet demand",
            m.unmet,
            m.highUnmet + " high priority",
            "orange",
          ],
          [
            Wallet,
            "Est. delivery cost",
            money(m.cost),
            "Pending viable trips",
            "blue",
          ],
        ]}
      />
      <div className="panels">
        <Network s={s} />
        <Card title="Simulate disruption">
          <div className="switches">
            {s.centres.map((c) => (
              <div key={c.id}>
                <b>{c.name}</b>
                <button
                  className="secondary"
                  onClick={() =>
                    mutate("centres/" + c.id, { active: !c.active }, "PATCH")
                  }
                >
                  {c.active ? "Close" : "Reopen"}
                </button>
              </div>
            ))}
          </div>
          <EditShelter {...props} />
        </Card>
      </div>
      <Comparison s={s} />
      <Requirements s={s} short />
      <Assigned s={s} />
    </>
  );
}
export function Volunteers({ s, mutate }) {
  const [v, set] = useState(s.volunteers[0].id);
  return (
    <>
      <Card
        title="Delivery commitments"
        action={
          <label className="inline-label">
            Claim as
            <select value={v} onChange={(e) => set(e.target.value)}>
              {s.volunteers.map((x) => (
                <option key={x.id} value={x.id}>
                  {x.name}
                </option>
              ))}
            </select>
          </label>
        }
      >
        <Table
          labels={[
            "Volunteer",
            "Bundle",
            "Contents",
            "Route",
            "Status",
            "Actions",
          ]}
          rows={[...s.claims].reverse().map((c) => {
            const b = get(s.bundles, c.bundleId),
              blocked = s.plan.commitments.find((x) => x.id === c.id)?.blocked;
            const path = "claims/" + c.id;
            return [
              get(s.volunteers, c.volunteerId).name,
              b.id,
              b.quantity + " " + b.type,
              get(s.centres, b.centreId).name +
                " → " +
                get(s.shelters, c.shelterId).name,
              <Badge value={blocked ? "Blocked" : c.status} />,
              c.status === "claimed" ? (
                <div className="flex gap-3">
                  <button
                    className="secondary"
                    disabled={blocked}
                    onClick={() => mutate(path + "/complete")}
                  >
                    Complete
                  </button>
                  <button
                    className="link bad"
                    onClick={() => mutate(path + "/cancel")}
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                "—"
              ),
            ];
          })}
        />
      </Card>
      <Assigned s={s} claim={(a) => mutate("claims", payload(s, a, v))} />
    </>
  );
}
export function Lab({ s, run, storage }) {
  const [choice, choose] = useState(""),
    [result, set] = useState(null);
  const choices = routes(s).filter((x) => !x.status);
  const a = get(choices, choice) || choices[0];
  async function race() {
    const jobs = Array.from({ length: 10 }, (_, i) =>
      payload(s, a, s.volunteers[i % s.volunteers.length].id),
    );
    const responses = await Promise.all(
      jobs.map(async (body) => {
        try {
          const r = await api("claims", body);
          return { body, status: r.status, message: r.claim.status };
        } catch (e) {
          return { body, status: e.status || 0, message: e.message };
        }
      }),
    );
    const snapshot = await api("scenario");
    const { plan } = snapshot.state;
    const winners = responses.filter((r) => r.status === 201),
      conflicts = responses.filter((r) => r.status === 409);
    set({
      a,
      responses,
      winners,
      conflicts,
      rev: snapshot.state.revision,
      before: s.plan.inventory,
      after: plan.inventory,
      count: plan.commitments.filter((c) => c.bundleId === a.id).length,
    });
    choose("");
    return snapshot;
  }
  async function replay() {
    const r = await api("claims", result.winners[0].body);
    set({
      ...result,
      retry:
        "HTTP " +
        r.status +
        " · " +
        (r.replay ? "Replayed existing claim" : "New claim") +
        " · revision " +
        r.state.revision,
    });
    return r;
  }
  return (
    <>
      <Card
        title="10 simultaneous requests"
        action={<span className="muted">{storage}</span>}
      >
        <div className="p-5 space-y-4">
          <p>
            Ten distinct claim IDs compete for one physical bundle. The winner
            keeps a real assignment until you cancel or complete it in
            Volunteers.
          </p>
          {a ? (
            <div className="flex flex-wrap gap-3 items-end">
              <label>
                Assigned bundle
                <select value={a.id} onChange={(e) => choose(e.target.value)}>
                  {choices.map((x) => (
                    <option key={x.id} value={x.id}>
                      {x.id} · {x.quantity} {x.type} → {x.to}
                    </option>
                  ))}
                </select>
              </label>
              <button className="primary" onClick={() => run(race)}>
                <FlaskConical size={16} /> Run race
              </button>
            </div>
          ) : (
            <Empty>
              No assigned bundles. Reopen centres or increase demand.
            </Empty>
          )}
        </div>
      </Card>
      {result && (
        <Card
          title={"Results · " + result.a.id + " · r" + result.rev}
          action={
            result.winners.length === 1 && (
              <button className="secondary" onClick={() => run(replay)}>
                Retry winning key
              </button>
            )
          }
        >
          <div className="p-5 space-y-2" aria-live="polite">
            <h2>
              {result.winners.length} won · {result.conflicts.length} conflicts
              · {10 - result.winners.length - result.conflicts.length} other
            </h2>
            <p>
              {result.count} active or delivered record(s) for {result.a.id} ·
              Available {result.before.available} → {result.after.available} ·
              Claimed {result.before.claimed} → {result.after.claimed}
            </p>
            <p>
              {result.after.balanced && result.after.available >= 0
                ? "Inventory balanced"
                : "Inventory requires review"}{" "}
              · {result.after.total} items
            </p>
            {result.retry && <b>{result.retry}</b>}
          </div>
          <Table
            labels={["Request", "Claim ID", "Volunteer", "HTTP", "Outcome"]}
            rows={result.responses.map((r, i) => [
              i + 1,
              r.body.claimId,
              get(s.volunteers, r.body.volunteerId).name,
              r.status || "Network",
              r.message,
            ])}
          />
        </Card>
      )}
      <Inventory s={s} />
    </>
  );
}
export function Technical({ s, storage }) {
  return (
    <>
      <Card
        title="System details"
        action={<span className="revision">Revision {s.revision}</span>}
      >
        <div className="p-5 space-y-4">
          <p>
            <b>Connected storage · {storage}</b>
          </p>
          <p>
            {storage === "SQLite preview"
              ? "This offline preview uses Node HTTP and a local SQLite file. AWS services are inactive."
              : "The API uses AWS SDK v3 with consistent reads and conditional DynamoDB writes."}
          </p>
          <p>
            The SAM template connects API Gateway to a Node.js 22 Lambda and one
            DynamoDB table. SAM local emulates the API and Lambda in Docker.
          </p>
          <p>
            <b>Planning.</b> Reserve claimed and delivered quantities. Rank
            requests by urgency, then remaining demand. Prefer lower trip costs,
            subtracting ₹15 for keeping a previous assignment. Only whole
            bundles fit. This greedy strategy can leave avoidable shortages.
          </p>
          <p>
            <b>Exceptions.</b> Blocked claims still reserve stock and demand.
            Cancel the commitment to allow replacement. Excess claims remain
            visible until resolved. Completed deliveries are final.
          </p>
          <p>
            <b>Concurrency.</b> Each mutation must match the stored revision. A
            lost write reloads state. Retrying a successful claim ID with the
            same details returns its existing record. Reset starts a new epoch.
          </p>
          <p>
            Fictional data and costs. No authentication or volunteer identity
            checks. For demonstrations only.
          </p>
        </div>
      </Card>
      <Events s={s} />
    </>
  );
}

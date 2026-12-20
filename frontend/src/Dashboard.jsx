import React, { useState } from "react";
import {
  Boxes,
  Warehouse,
  House,
  ShieldCheck,
  ArrowUpRight,
  TriangleAlert,
  PackageOpen,
  ClipboardList,
  ArrowRight,
  History,
  Route,
} from "lucide-react";
import { sum, get, routes, money } from "./data";
export function Card({ title, action, children, cls = "" }) {
  return (
    <section className={"card " + cls}>
      <div className="card-head">
        <h2>{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}
export function Badge({ value }) {
  return <span className={"badge " + value}>{value}</span>;
}
export function Empty({ children }) {
  return <p className="empty">{children}</p>;
}
export function KPIs({ stats }) {
  return (
    <div className="kpis">
      {stats.map(([Icon, title, value, subtitle, tone]) => (
        <section className="card kpi" key={title}>
          <div className="flex items-center gap-2.5">
            <span className={"tile " + tone}>
              <Icon size={18} />
            </span>
            {title}
          </div>
          <strong>{value}</strong>
          <span className="muted">{subtitle}</span>
        </section>
      ))}
    </div>
  );
}
export function Network({ s, go }) {
  const [type, filter] = useState("all"),
    [focus, select] = useState("");
  const trips = routes(s).filter((a) => type === "all" || a.type === type);
  const relevant = trips.filter(
    (a) => !focus || [a.centreId, a.shelterId].includes(focus),
  );
  const paths = [];
  s.centres.forEach((c, i) =>
    s.shelters.forEach((h, j) => {
      const loads = trips.filter(
        (a) => a.centreId === c.id && a.shelterId === h.id,
      );
      if (!loads.length) return;
      const y1 = (i + 0.5) * 100,
        y2 = (j + 0.5) * 60;
      const blocked = loads.some((a) => a.blocked);
      const active = !focus || [c.id, h.id].includes(focus);
      const d = "M0 " + y1 + " C135 " + y1 + " 165 " + y2 + " 300 " + y2;
      paths.push(
        <path
          key={c.id + h.id}
          d={d}
          fill="none"
          stroke={blocked ? "#db5145" : "url(#flow)"}
          strokeOpacity={active ? 0.78 : 0.09}
          strokeDasharray={blocked ? "6 5" : undefined}
          strokeWidth={2 + sum(loads, "quantity") * 0.14}
        >
          <title>
            {c.name +
              " \u2192 " +
              h.name +
              " \u00b7 " +
              sum(loads, "quantity") +
              " items"}
          </title>
        </path>,
      );
    }),
  );
  const nodes = (list, left) => (
    <div className="nodes">
      {list.map((n) => {
        const matches = trips.filter(
          (a) => n.id === (left ? a.centreId : a.shelterId),
        );
        const Icon = left ? Warehouse : House;
        return (
          <button
            key={n.id}
            aria-pressed={focus === n.id}
            onClick={() => select(n.id === focus ? "" : n.id)}
            className={
              "node " +
              (left ? "source" : "sink") +
              (n.active === false ? " closed" : "")
            }
          >
            <span className="symbol">
              <Icon size={17} />
            </span>
            <span>
              <b>{n.name}</b>
              <small>
                {n.active === false
                  ? "Closed"
                  : sum(matches, "quantity") + " items"}
                {matches.some((a) => a.blocked) ? " · blocked" : ""}
              </small>
            </span>
            {!left && (
              <i
                title={n.urgency + " urgency"}
                className={"dot " + n.urgency}
              />
            )}
          </button>
        );
      })}
    </div>
  );
  return (
    <Card
      title="Distribution network"
      cls="network"
      action={
        <select
          aria-label="Network item"
          value={type}
          onChange={(e) => filter(e.target.value)}
        >
          <option value="all">All items</option>
          <option value="blankets">Blankets</option>
          <option value="jackets">Jackets</option>
        </select>
      }
    >
      <div className="graph">
        <div className="flex justify-between eyebrow">
          <span>Collection centres</span>
          <span>Shelters</span>
        </div>
        <div className="diagram">
          {nodes(s.centres, true)}
          <svg
            viewBox="0 0 300 300"
            preserveAspectRatio="none"
            aria-label="Active assignments and claims. Thicker lines carry more items."
            role="img"
          >
            <defs>
              <linearGradient
                id="flow"
                x1="0%"
                x2="100%"
                y1="0%"
                y2="0%"
                gradientUnits="userSpaceOnUse"
              >
                <stop stopColor="#6198e4" />
                <stop offset="1" stopColor="#12b69a" />
              </linearGradient>
            </defs>
            {paths}
          </svg>
          {nodes(s.shelters, false)}
        </div>
      </div>
      <div className="network-foot">
        <span className="flex gap-2 items-center">
          <Route size={15} />
          {relevant.length} trips · {sum(relevant, "quantity")} items ·{" "}
          {money(sum(relevant, "cost"))}
        </span>
        {focus ? (
          <button className="link" onClick={() => select("")}>
            Clear filter
          </button>
        ) : go ? (
          <button className="link" onClick={() => go(3)}>
            View planner <ArrowUpRight size={15} />
          </button>
        ) : (
          <small>Select a location</small>
        )}
      </div>
      {focus && (
        <div className="route-detail">
          {!relevant.length
            ? "No pending trips"
            : relevant.map((a) => (
                <span key={a.id}>
                  {a.id} · {a.from} → {a.to} · {a.quantity} {a.type}{" "}
                  {a.blocked ? "(blocked)" : money(a.cost)}
                </span>
              ))}
        </div>
      )}
    </Card>
  );
}
export function Coverage({ s }) {
  const m = s.plan.metrics;
  return (
    <Card
      title="Shelter coverage"
      cls="coverage"
      action={<span className="muted">By item count</span>}
    >
      <div className="cover-body">
        <div className="flex items-baseline gap-2">
          <strong>
            {m.demand ? Math.round(100 * (1 - m.unmet / m.demand)) + "%" : "—"}
          </strong>
          <span className="muted">of demand covered</span>
        </div>
        <div className="legend">
          <span>
            <i />
            Covered
          </span>
          <span>
            <i />
            Unmet
          </span>
        </div>
        {s.shelters.map((h) => {
          const rows = s.plan.rows.filter((r) => r.id === h.id);
          const total = sum(rows, "demand"),
            covered = total - sum(rows, "unmet");
          return (
            <div className="bar" key={h.id}>
              <div className="flex justify-between">
                <b>{h.name}</b>
                <span>
                  {covered} <span className="muted">/ {total}</span>
                </span>
              </div>
              <div
                className="track"
                style={!total ? { background: "#edf1f4" } : {}}
              >
                <div
                  style={{ width: total ? (covered * 100) / total + "%" : 0 }}
                />
              </div>
            </div>
          );
        })}
        <p className="muted">
          Includes planned, deliverable and delivered items up to each request.
        </p>
      </div>
    </Card>
  );
}
export function Events({ s }) {
  return (
    <Card
      title="Recent activity"
      action={<History size={17} className="muted" />}
    >
      {s.events.slice(0, 6).map((e) => (
        <div className="event" key={e.revision}>
          <span className="revision">r{e.revision}</span>
          <span>{e.why}</span>
          <small>
            {e.at
              ? new Date(e.at).toLocaleTimeString([], {
                  hour: "2-digit",
                  minute: "2-digit",
                })
              : "Seed"}
          </small>
        </div>
      ))}
    </Card>
  );
}
export function Inventory({ s }) {
  const inv = s.plan.inventory;
  return (
    <Card
      title="Inventory balance"
      action={
        <span className={"check " + (!inv.balanced ? "bad" : "")}>
          <ShieldCheck size={15} />
          {inv.balanced ? "Balanced" : "Review"}
        </span>
      }
    >
      <div className="p-5">
        <div className="stack">
          {["available", "claimed", "delivered", "unavailable"].map((k) => (
            <i
              key={k}
              className={k}
              style={{ width: (inv[k] / inv.total) * 100 + "%" }}
            />
          ))}
        </div>
        <div className="counts">
          {["available", "claimed", "delivered", "unavailable"].map((k) => (
            <span key={k}>
              <i className={k} />
              {k}
              <b>{inv[k]}</b>
            </span>
          ))}
        </div>
        <p className="muted mt-4">
          Available includes unclaimed assignments. Closed centres hold
          unavailable stock.
        </p>
      </div>
    </Card>
  );
}
export function Overview({ s, go }) {
  const i = s.plan.inventory,
    m = s.plan.metrics;
  return (
    <>
      <KPIs
        stats={[
          [
            Boxes,
            "Total inventory",
            i.total,
            s.bundles.length +
              " bundles across " +
              s.centres.length +
              " centres",
            "blue",
          ],
          [
            PackageOpen,
            "Available",
            i.available,
            i.claimed + " claimed · " + i.delivered + " delivered",
            "green",
          ],
          [
            ClipboardList,
            "Outstanding demand",
            m.outstanding,
            m.unmet + " unmet after planning",
            "orange",
          ],
          [
            TriangleAlert,
            "High-priority gap",
            m.highUnmet,
            "Unmet items at urgent shelters",
            "red",
          ],
        ]}
      />
      <div className="panels">
        <Network s={s} go={go} />
        <Coverage s={s} />
      </div>
      <div className="panels">
        <Events s={s} />
        <Inventory s={s} />
      </div>
    </>
  );
}
export function Comparison({ s }) {
  const c = s.comparison;
  return (
    <Card
      title="Plan comparison"
      action={<span className="revision">r{s.revision}</span>}
    >
      {!c ? (
        <Empty>Change a centre or shelter to compare plans.</Empty>
      ) : (
        <div className="p-5">
          <b>{c.why}</b>
          <div className="compare">
            {["unmet", "highUnmet", "cost", "blocked", "excess"].map((k, i) => (
              <div key={k}>
                <small>
                  {
                    [
                      "Unmet items",
                      "Urgent gap",
                      "Trip cost",
                      "Blocked items",
                      "Excess claimed",
                    ][i]
                  }
                </small>
                <b>
                  {i === 2 ? money(c.before[k]) : c.before[k]}{" "}
                  <ArrowRight size={14} />{" "}
                  {i === 2 ? money(c.after[k]) : c.after[k]}
                </b>
              </div>
            ))}
          </div>
          <p>
            {c.preserved.length} viable claims preserved · {c.changes.length}{" "}
            assignments changed
          </p>
          {c.changes.length > 0 && (
            <details>
              <summary>Inspect changes</summary>
              {c.changes.map((row) => (
                <div key={row.id}>
                  {row.id} · {get(s.shelters, row.from)?.name || "Unassigned"} →{" "}
                  {get(s.shelters, row.to)?.name ||
                    (s.plan.commitments.some((a) => a.bundleId === row.id)
                      ? "Committed"
                      : "Unassigned")}
                </div>
              ))}
            </details>
          )}
        </div>
      )}
    </Card>
  );
}

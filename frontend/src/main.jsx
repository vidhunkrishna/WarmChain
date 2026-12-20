import React, { useState, useEffect, useRef } from "react";
import { createRoot } from "react-dom/client";
import {
  Snowflake,
  LayoutDashboard,
  Warehouse,
  House,
  Waypoints,
  Users,
  FlaskConical,
  Layers3,
  RotateCcw,
  RefreshCw,
  ArrowRight,
  Menu,
  ChevronRight,
  TriangleAlert,
  Play,
  X,
  Info,
} from "lucide-react";
import { Overview } from "./Dashboard";
import {
  Centres,
  Shelters,
  Planner,
  Volunteers,
  Lab,
  Technical,
} from "./Operations";
import { api } from "./data";
import "./style.css";

const pages = [
  [
    "Overview",
    LayoutDashboard,
    Overview,
    "Relief overview",
    "Track winter supplies, shelter needs and delivery commitments.",
  ],
  [
    "Collection centres",
    Warehouse,
    Centres,
    "Collection centres",
    "Inspect each bundle and change pickup availability.",
  ],
  [
    "Shelters",
    House,
    Shelters,
    "Shelters",
    "Adjust total requests, including items already received.",
  ],
  [
    "Allocation planner",
    Waypoints,
    Planner,
    "Allocation planner",
    "Explore routes, simulate disruptions and review the latest plan.",
  ],
  [
    "Volunteers",
    Users,
    Volunteers,
    "Volunteer workspace",
    "Select a volunteer to claim a bundle. Demo operators can manage all trips.",
  ],
  [
    "Concurrency Lab",
    FlaskConical,
    Lab,
    "Concurrency Lab",
    "Test claim protection against the connected database.",
  ],
  [
    "System details",
    Layers3,
    Technical,
    "System details",
    "Inspect the architecture, planning rules and revision history.",
  ],
];
export function App({ initialPage = 0, initialData = null }) {
  const [page, setPage] = useState(initialPage),
    [open, toggle] = useState(false),
    [data, setData] = useState(initialData);
  const [busy, loading] = useState(false),
    [error, fail] = useState(""),
    [notice, tell] = useState("");
  const lock = useRef(false),
    timer = useRef();
  const [label, , View, title, subtitle] = pages[page];
  const s = data?.state;
  function go(i) {
    setPage(i);
    toggle(false);
    window.scrollTo(0, 0);
  }
  async function run(fn, message) {
    if (lock.current) return;
    lock.current = true;
    loading(true);
    fail("");
    tell("");
    try {
      const d = await fn();
      setData(d);
      if (message) {
        tell(message === true ? d.state.events[0].why : message);
        clearTimeout(timer.current);
        timer.current = setTimeout(() => tell(""), 4000);
      }
    } catch (e) {
      fail(e.message);
      try {
        setData(await api("scenario"));
      } catch {}
    } finally {
      loading(false);
      lock.current = false;
    }
  }
  const reload = () => run(() => api("scenario"), "Scenario refreshed");
  useEffect(() => {
    run(() => api("scenario"));
  }, []);
  function mutate(path, body = {}, method = "POST") {
    return run(
      () => api(path, { revision: s.revision, ...body }, method),
      true,
    );
  }
  const m = s?.plan.metrics;
  return (
    <div
      className={"app " + (open ? "show-nav" : "")}
      onKeyDown={(e) => {
        if (e.key === "Escape") toggle(false);
      }}
    >
      {open && (
        <button
          className="veil"
          aria-label="Dismiss navigation"
          onClick={() => toggle(false)}
        />
      )}
      <aside>
        <div className="brand">
          <span>
            <Snowflake size={23} strokeWidth={2.2} />
          </span>
          WarmChain
        </div>
        <nav>
          {pages.map(([name, Icon], i) => (
            <React.Fragment key={name}>
              {i === 0 && <div className="eyebrow">Operations</div>}
              {i === 5 && <div className="eyebrow">Developer tools</div>}
              <button
                aria-current={page === i ? "page" : undefined}
                onClick={() => go(i)}
              >
                <Icon size={18} />
                {name}
              </button>
            </React.Fragment>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="demo">
            <b>
              <Info size={15} />
              Synthetic demo
            </b>
            <p>Fictional relief data. No authentication.</p>
          </div>
          <button
            disabled={!s || busy}
            onClick={() => {
              if (
                window.confirm(
                  "Reset the entire synthetic scenario? This clears all demo changes and claims.",
                )
              )
                mutate("scenario/reset");
            }}
          >
            <RotateCcw size={16} />
            Reset scenario
          </button>
        </div>
      </aside>
      <main>
        <header>
          <button
            className="mobile icon"
            aria-label="Menu"
            onClick={() => toggle(!open)}
          >
            <Menu size={20} />
          </button>
          <span className="crumb">
            Workspace <ChevronRight size={14} />
          </span>
          <b>{label}</b>
          <div className="grow" />
          <div className="status">
            <i className={error ? "warning" : ""} />
            {data?.storage || "Connecting"}
          </div>
          {s && <span className="revision">Rev {s.revision}</span>}
          <button
            className="icon"
            disabled={busy}
            onClick={reload}
            title="Refresh scenario"
            aria-label="Refresh scenario"
          >
            <RefreshCw className={busy ? "animate-spin" : ""} size={16} />
          </button>
        </header>
        <div className="content">
          <div className="title">
            <div>
              <h1>{title}</h1>
              <p>{subtitle}</p>
            </div>
            {s && page === 0 && (
              <button className="primary" onClick={() => go(3)}>
                Open planner <ArrowRight size={16} />
              </button>
            )}
            {s && page === 3 && (
              <button
                disabled={busy}
                className="primary"
                onClick={() => mutate("plans")}
              >
                <Play size={15} /> Generate plan
              </button>
            )}
          </div>
          <p className="mobile-note">Synthetic demo · No authentication</p>
          {error && (
            <div className="alert" role="alert">
              {error}
              <button className="link" onClick={reload}>
                Reload
              </button>
            </div>
          )}
          {notice && (
            <div className="toast" role="status">
              {notice}
              <button aria-label="Dismiss" onClick={() => tell("")}>
                <X size={16} />
              </button>
            </div>
          )}
          {busy && (
            <div className="progress" role="status">
              Syncing scenario…
            </div>
          )}
          {s && (
            <>
              {!!(m.blocked + m.excess + m.deliveredSurplus) && (
                <div className="alert">
                  <TriangleAlert size={17} />
                  <span>
                    {m.blocked} blocked items · {m.excess} excess claimed ·{" "}
                    {m.deliveredSurplus} excess delivered. Review the shelter
                    breakdown before dispatch.
                  </span>
                  <button
                    className="link"
                    onClick={() => go(page === 2 ? 4 : 2)}
                  >
                    {page === 2 ? "Volunteers" : "Shelters"}
                  </button>
                </div>
              )}
              <fieldset disabled={busy} className="sections">
                <View
                  key={page + "-" + s.epoch}
                  {...{ s, mutate, go, run, storage: data.storage }}
                />
              </fieldset>
            </>
          )}
        </div>
      </main>
    </div>
  );
}
if (typeof document !== "undefined")
  createRoot(document.getElementById("root")).render(<App />);

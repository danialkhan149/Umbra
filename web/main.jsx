import React, { useState, useEffect, useCallback, useContext } from "react";
import { createRoot } from "react-dom/client";
import { Provider, useSelector } from "react-redux";
import {
  HashRouter,
  Routes,
  Route,
  NavLink,
  useNavigate,
  useParams,
  useSearchParams,
  Navigate,
} from "react-router-dom";
import "bootstrap/dist/css/bootstrap-grid.min.css";
import "./style.css";
import { store, Session, receive, clear, request, useDraft } from "./state";
import "./edition.css";
import { Planning, Observe, Review, Publication } from "./Pages";
const pages = {
  plan: ["Planning", Planning],
  observe: ["Observation", Observe],
  review: ["Reconstruction", Review],
  publication: ["Publication", Publication],
};
function Brand() {
  return (
    <div className="brand">
      <i />
      Umbra
    </div>
  );
}
function Login({ login, message }) {
  const navigate = useNavigate();
  const destination = location.hash.match(/^#\/([a-z0-9-]{1,40})\//);
  const [name, change] = useState(destination?.[1] ?? "meridian");
  const [role, set] = useState("director"),
    [password, type] = useState(""),
    [error, warn] = useState(message),
    [busy, wait] = useState(false);
  return (
    <main className="entry">
      <div className="mast">
        <Brand />
        <small>Observation network</small>
        <small>01 / Campaign entry</small>
      </div>
      <div className="orbit" />
      <div className="orbit second" />
      <div className="orbit third" />
      <div className="hero-copy">
        <small>One star. One moving shadow.</small>
        <h1>
          The night
          <br />a star <em>disappeared.</em>
        </h1>
      </div>
      <div className="access">
        <div className="intro">
          Choose where to look. Record what happened. Trace the shadow from the
          evidence.<div>Field operations　 /　 Fall 2026</div>
        </div>
        <form
          className="ticket"
          onSubmit={async (e) => {
            e.preventDefault();
            wait(true);
            try {
              const user = await request("/login", "", {
                name: role,
                password,
              });
              if (name !== destination?.[1])
                navigate(
                  "/" +
                    name +
                    "/" +
                    {
                      director: "plan",
                      observer: "observe",
                      analyst: "review",
                    }[role],
                  { replace: true },
                );
              login(user);
            } catch (e) {
              warn(
                e.status === 401 ? "Check your role and password." : e.message,
              );
              wait(false);
            }
          }}
        >
          <small>Umbra　 /　 {role} console</small>
          <h2>Open a campaign.</h2>
          <label>
            Campaign name
            <input
              required
              pattern={"[a-z0-9\\-]{1,40}"}
              value={name}
              onChange={(e) => change(e.target.value)}
            />
          </label>
          <label>
            Console role
            <select value={role} onChange={(e) => set(e.target.value)}>
              {["director", "observer", "analyst"].map((r) => (
                <option key={r} value={r}>
                  {r[0].toUpperCase() + r.slice(1)}
                </option>
              ))}
            </select>
          </label>
          <label>
            Password
            <input
              autoComplete="current-password"
              required
              type="password"
              placeholder="Enter your password"
              value={password}
              onChange={(e) => type(e.target.value)}
            />
          </label>
          <button className="primary" disabled={busy}>
            {busy ? "Signing in…" : "Enter observatory　 →"}
          </button>
          <p role="alert">{error}</p>
        </form>
      </div>
    </main>
  );
}
function Console({ id, page, at }) {
  const { role, logout, api } = useContext(Session),
    navigate = useNavigate();
  const n = useSelector((s) => s.night),
    events = useSelector((s) => s.events);
  const [name, type] = useState(id),
    [status, notice] = useState(""),
    [error, warn] = useState(""),
    [busy, wait] = useState(false);
  const url = "/api/night/" + id,
    scope = "umbra:" + role + ":" + id + ":";
  const [pending, save] = useDraft(scope + "pending", null);
  const [reload, refresh] = useState(0);
  useEffect(() => {
    let active = true,
      timer;
    const poll = async () => {
      try {
        const night = await api(url + (at ? "?at=" + at : ""));
        const events = store.getState().events;
        const rows =
          events.length === night.version
            ? events
            : (await api(url + "/events")).slice(0, night.version);
        if (active) {
          store.dispatch(receive({ night, events: rows }));
          warn("");
        }
      } catch (e) {
        if (active) warn("Unable to refresh · " + e.message);
      } finally {
        if (active && !at) timer = setTimeout(poll, 4000);
      }
    };
    poll();
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [reload, api, url, at]);
  useEffect(
    () => () => {
      store.dispatch(clear());
    },
    [],
  );
  async function write(payload) {
    const command = payload.key
      ? payload
      : { ...payload, key: crypto.randomUUID(), version: n.version };
    save(command);
    wait(true);
    notice("Sending…");
    try {
      const response = await api(url, command);
      save(null);
      notice("Accepted · " + command.action + " · v" + response.version);
      if (payload.key) {
        sessionStorage.removeItem(
          scope + (command.action === "report" ? "report" : "sites"),
        );
        window.location.reload();
      }
      return true;
    } catch (e) {
      if ([400, 403, 409].includes(e.status)) {
        save(null);
        notice("Rejected · " + e.message + ". Check the latest version.");
      } else notice("Acknowledgement unknown. Retry the same command safely.");
      return false;
    } finally {
      wait(false);
      refresh((x) => x + 1);
    }
  }
  const [title, Page] = pages[page];
  const route = (k) => "/" + id + "/" + k + (at ? "?at=" + at : "");
  return (
    <div className={"console " + page}>
      <header>
        <Brand />
        <nav>
          {Object.entries(pages)
            .filter(([k]) => k !== "publication" || n?.phase === "Sealed")
            .map(([k, [label]]) => (
              <NavLink key={k} to={route(k)}>
                {label}
              </NavLink>
            ))}
        </nav>
        <div className="account">
          {role} <button onClick={() => logout("")}>Sign out</button>
        </div>
      </header>
      <main className="wrap">
        <div className="line heading">
          <div>
            <small>
              {id}　/　{at ? "Historical v" + at : "Current"}　
              {n && "· " + n.phase + " · v" + n.version}
            </small>
            <h1 className="visually-hidden">{title}</h1>
          </div>
          <form
            className="switch"
            onSubmit={(e) => {
              e.preventDefault();
              navigate("/" + name + "/" + page);
            }}
          >
            <input
              aria-label="Campaign"
              pattern={"[a-z0-9\\-]{1,40}"}
              required
              value={name}
              onChange={(e) => type(e.target.value)}
            />
            <button>Open</button>
          </form>
        </div>
        {at && (
          <button
            className="primary"
            onClick={() => navigate("/" + id + "/" + page)}
          >
            Return to live
          </button>
        )}
        {page !== "publication" && (
          <div className="leadline">
            <div className="headline">
              {page === "plan" ? (
                <>
                  Choose your
                  <br />
                  <em>line of sight.</em>
                </>
              ) : page === "observe" ? (
                <>
                  What did
                  <br />
                  <em>you see?</em>
                </>
              ) : (
                <>
                  Read the
                  <br />
                  <em>shadow.</em>
                </>
              )}
            </div>
            <p>
              {page === "plan"
                ? n && (
                    <>
                      Separate possible paths with up to {n.world.limit}{" "}
                      stations and {n.world.budget} credits. Preview a network
                      before committing.
                    </>
                  )
                : page === "observe"
                  ? "Record what the telescope showed. Enter both contacts in local milliseconds."
                  : "Compare candidate paths and inspect how each reading affects the verdict."}
            </p>
          </div>
        )}
        <div role="status">{status}</div>
        {error && (
          <p role="alert">
            {error}{" "}
            <button onClick={() => refresh((x) => x + 1)}>Refresh</button>
          </p>
        )}
        {pending && !busy && !at && (
          <div className="entry">
            Pending {pending.action} · {pending.station} {pending.kind}{" "}
            {pending.start} {pending.end} · v{pending.version}{" "}
            <button onClick={() => write(pending)}>Retry same command</button>
          </div>
        )}
        {n ? (
          <>
            <Page
              {...{
                n,
                url,
                at,
                write,
                scope,
                blocked: busy || !!pending || !!error,
              }}
            />
            <details className="journal">
              <summary>Decision journal　/　{events.length}</summary>
              <NavLink to={"/" + id + "/" + page + "?at=0"}>
                v0 · Opening state
              </NavLink>
              {events.map((e) => (
                <div className="entry" key={e.version}>
                  <NavLink to={"/" + id + "/" + page + "?at=" + e.version}>
                    v{e.version} · {e.command.action}{" "}
                    {e.command.sites?.join(", ")} {e.command.station}{" "}
                    {e.command.kind}{" "}
                    {e.command.revision && "r" + e.command.revision}{" "}
                    {e.command.start} {e.command.end}
                  </NavLink>
                  　{e.actor} · {e.at}
                </div>
              ))}
            </details>
          </>
        ) : (
          !error && "Loading campaign…"
        )}
      </main>
    </div>
  );
}
function Destination() {
  const { id, page } = useParams(),
    [query] = useSearchParams(),
    at = query.get("at");
  if (!Object.hasOwn(pages, page) || !/^[a-z0-9-]{1,40}$/.test(id))
    return <Home />;
  return <Console key={id + ":" + at} {...{ id, page, at }} />;
}
function Home() {
  const { role } = useContext(Session);
  return (
    <Navigate
      replace
      to={
        "/meridian/" +
        { director: "plan", observer: "observe", analyst: "review" }[role]
      }
    />
  );
}
function App() {
  const [user, set] = useState(() =>
      JSON.parse(sessionStorage.getItem("umbra:user")),
    ),
    [message, warn] = useState("");
  const logout = useCallback((msg) => {
    for (const k of Object.keys(sessionStorage))
      if (k.startsWith("umbra:") && (!msg || k === "umbra:user"))
        sessionStorage.removeItem(k);
    store.dispatch(clear());
    warn(msg);
    set(null);
  }, []);
  const api = useCallback(
    async (url, body) => {
      try {
        return await request(url, user.token, body);
      } catch (e) {
        if (
          e.status === 401 &&
          JSON.parse(sessionStorage.getItem("umbra:user"))?.token === user.token
        )
          logout("Session expired. Sign in to resume.");
        throw e;
      }
    },
    [user, logout],
  );
  if (!user)
    return (
      <Login
        message={message}
        login={(u) => {
          sessionStorage.setItem("umbra:user", JSON.stringify(u));
          set(u);
        }}
      />
    );
  return (
    <Session.Provider value={{ role: user.role, logout, api }}>
      <Routes>
        <Route path="/:id/:page" element={<Destination />} />
        <Route path="*" element={<Home />} />
      </Routes>
    </Session.Provider>
  );
}
createRoot(document.getElementById("root")).render(
  <Provider store={store}>
    <HashRouter>
      <App />
    </HashRouter>
  </Provider>,
);

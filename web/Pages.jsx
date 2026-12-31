import React, { useState, useContext } from "react";
import { useRemote, useDraft, pct, fmt, list, Session } from "./state";
import { Track, MapView, contact } from "./Art";
const opts = (items) => items.map((x) => <option key={x}>{x}</option>);
function Plan({ name, p }) {
  return (
    <div className="summary">
      <small>{name}</small>
      <p>{list(p?.sites)}</p>
      {p && (
        <b>
          {p.cost} cr · {fmt(p.score)}
        </b>
      )}
    </div>
  );
}
function Calibration({ n }) {
  const [filter, set] = useState(""),
    [model, choose] = useState(n.model.selected);
  const { data, error } = useRemote("/api/calibration?" + filter);
  const row = data?.[model];
  return (
    <details>
      <summary>Weather calibration · test nights 91–120</summary>
      <p>
        Current archive · {n.model.version} · lower Brier scores are better.
      </p>
      <select
        aria-label="Forecast model"
        value={model}
        onChange={(e) => choose(e.target.value)}
      >
        {opts(["logit", "table", "constant"])}
      </select>
      <select
        aria-label="Filter calibration"
        value={filter}
        onChange={(e) => set(e.target.value)}
      >
        <option value="">All stations</option>
        {["station", "zone"].map((k) =>
          [
            ...new Set(
              n.world.stations.map((s) => (k === "station" ? s.id : s.zone)),
            ),
          ].map((id) => (
            <option key={k + id} value={k + "=" + encodeURIComponent(id)}>
              {k} · {id}
            </option>
          )),
        )}
      </select>
      {row ? (
        <>
          <p>
            {row.n} samples · Brier {fmt(row.brier)} · usable{" "}
            {pct(row.observed)}
          </p>
          {row.bands.map((b) => (
            <div className="line" key={b.lower}>
              {Math.round(b.lower * 100)}–{Math.round(b.lower * 100 + 20)}%{" "}
              <span>n={b.n}</span>
              <span>
                Forecast {pct(b.predicted)} · observed {pct(b.observed)}
              </span>
            </div>
          ))}
        </>
      ) : (
        error || "Loading…"
      )}
    </details>
  );
}
export function Planning({ n, url, at, write, blocked, scope }) {
  const { role } = useContext(Session);
  const w = n.world,
    [disk, setH] = useState(n.posterior[0].id),
    h = w.hypotheses.find((b) => b.id === disk);
  const [active, setActive] = useState(w.stations[0].id),
    [draft, setDraft] = useDraft(scope + "sites", null);
  const [exclude, remove] = useState(""),
    [extra, add] = useState(false);
  const [preview, show] = useState(false);
  const study = useRemote(
    url +
      "/plans?exclude=" +
      encodeURIComponent(exclude) +
      "&extra=" +
      Number(extra) +
      (at ? "&at=" + at : ""),
  );
  const a = study.data,
    rec = a?.optimum;
  const sites = preview ? (rec?.sites ?? []) : (draft ?? n.sites);
  const scored = useRemote(
    sites.length && !preview
      ? url + "/score?sites=" + encodeURIComponent(sites.join(","))
      : null,
  );
  const plan = preview ? rec : scored.data;
  const cost = w.stations.reduce(
    (sum, s) => sum + (sites.includes(s.id) ? s.cost : 0),
    0,
  );
  const editable = !at && role === "director" && n.phase === "Draft";
  const toggle = (id) => {
    show(false);
    setDraft(
      sites.includes(id) ? sites.filter((v) => v !== id) : [...sites, id],
    );
  };
  const delta = a?.change.pairs[0];
  return (
    <>
      <div className="split">
        <MapView {...{ n, h, setH, active, setActive, sites }} />
        <aside>
          <small>
            01 / Deployment ·{" "}
            {preview
              ? "Preview"
              : draft
                ? "Unsaved preview"
                : n.phase === "Draft"
                  ? "Saved"
                  : "Locked"}
          </small>
          <h2>Station network</h2>
          <div className="line">
            <b>
              {sites.length} / {w.limit} sites
            </b>
            <span>
              {cost} / {w.budget + Number(preview && extra)} credits
            </span>
          </div>
          <div className="meter">
            <i
              style={{ width: Math.min(100, (cost / w.budget) * 100) + "%" }}
            />
          </div>
          <div className="stationlist">
            {w.stations.map((s) => (
              <label key={s.id}>
                <input
                  type="checkbox"
                  checked={sites.includes(s.id)}
                  onChange={() => {
                    setActive(s.id);
                    toggle(s.id);
                  }}
                />
                {s.id}
                <span>
                  {pct(w.forecasts[s.id])} · {s.cost} cr
                </span>
              </label>
            ))}
          </div>
          <div className="line">
            <button disabled={!rec} onClick={() => show(true)}>
              Preview optimum
            </button>
            <button
              onClick={() => {
                show(false);
                setDraft(null);
              }}
            >
              Reset
            </button>
          </div>
          <p role="status">
            {study.error ||
              (!preview && scored.error) ||
              (plan
                ? "Score " +
                  fmt(plan.score) +
                  " · " +
                  plan.unused +
                  " credits left"
                : sites.length
                  ? "Calculating…"
                  : "Choose stations or preview the optimum.")}
          </p>
          {editable && (
            <div className="line">
              <button
                className="primary"
                disabled={blocked || !plan || cost > w.budget}
                onClick={async () => {
                  if (await write({ action: "plan", sites })) {
                    show(false);
                    setDraft(null);
                  }
                }}
              >
                Save plan
              </button>
              <button
                disabled={blocked || !n.sites.length || preview || !!draft}
                onClick={() => write({ action: "lock" })}
              >
                Lock saved plan
              </button>
            </div>
          )}
        </aside>
      </div>
      <section>
        <div className="line">
          <h2>Compare deployments</h2>
          <small>Preview only · {n.model.version}</small>
        </div>
        <div className="line">
          <label>
            Exclude{" "}
            <select value={exclude} onChange={(e) => remove(e.target.value)}>
              <option value="">No station</option>
              {opts(w.stations.map((s) => s.id))}
            </select>
          </label>
          <label>
            <input
              type="checkbox"
              checked={extra}
              onChange={(e) => add(e.target.checked)}
            />{" "}
            One extra credit
          </label>
        </div>
        <div className="row g-2">
          {[
            ["Saved", n.plan],
            ["Selection", plan],
            ["Original optimum", a?.original],
            ["Scenario optimum", rec],
          ].map(([name, p]) => (
            <div key={name} className="col-6 col-lg-3">
              <Plan {...{ name, p }} />
            </div>
          ))}
        </div>
        {plan && (
          <p>
            Added {list(sites.filter((id) => !n.sites.includes(id)))} · Removed{" "}
            {list(n.sites.filter((id) => !sites.includes(id)))} · Score change{" "}
            {fmt(plan.score - (n.plan?.score || 0))} · Credit change{" "}
            {plan.cost - (n.plan?.cost || 0)}
          </p>
        )}
        {a && (
          <>
            <p>
              {rec.examined} feasible plans · scenario Δ {fmt(a.change.score)} ·
              largest pair change {delta.left}/{delta.right} {fmt(delta.delta)}
            </p>
            <details>
              <summary>Alternative policies & pair contributions</summary>
              <div className="row g-2">
                {["greedy", "threshold", "constant"].map((key, i) => (
                  <div className="col-md-4" key={key}>
                    <Plan
                      name={
                        [
                          "Highest forecast first",
                          "Above 70%",
                          "Constant model",
                        ][i]
                      }
                      p={a[key]}
                    />
                  </div>
                ))}
              </div>
              <p>
                For {plan ? "your selection" : "the optimum"} · Δ relative to
                scenario optimum
              </p>
              <div className="table-responsive">
                <table>
                  <thead>
                    <tr>
                      {[
                        "Pair",
                        "Distinguishing sites",
                        "Zone maxima",
                        "Gain",
                        "Δ",
                        "Above 70% gain",
                      ].map((k) => (
                        <th key={k}>{k}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {(plan ?? rec).pairs.map((p, i) => (
                      <tr key={i}>
                        <td>
                          {p.left}/{p.right}
                        </td>
                        <td>{list(p.sites)}</td>
                        <td>
                          {list(
                            Object.entries(p.zones).map(
                              ([z, v]) => z + " " + pct(v),
                            ),
                          )}
                        </td>
                        <td>{fmt(p.gain)}</td>
                        <td>{fmt(p.gain - rec.pairs[i].gain)}</td>
                        <td>{fmt(a.threshold?.pairs[i].gain)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </details>
          </>
        )}
        <details>
          <summary>Station data & predicted contacts · {disk}</summary>
          {w.stations.map((s) => (
            <p key={s.id}>
              <b>{s.id}</b> ({s.x}, {s.y}) km · zone {s.zone} · {s.cost} cr ·
              clock {s.clock} ms · {contact(s, h, w.speed)} ·{" "}
              {n.reports.find((r) => r.station === s.id)?.kind ??
                (n.sites.includes(s.id) ? "Pending" : "Off network")}
              <br />
              Cloud {s.cloud}% · humidity {s.humidity}% · wind {s.wind} m/s ·
              usable {pct(w.forecasts[s.id])}
            </p>
          ))}
        </details>
        <Calibration n={n} />
      </section>
    </>
  );
}
export function Observe({ n, at, scope, blocked, write }) {
  const { role } = useContext(Session);
  const [draft, save] = useDraft(scope + "report", null);
  const d = draft ?? { station: n.sites[0], kind: "MISS", start: "", end: "" };
  const update = (k, v) => save({ ...d, [k]: v });
  const last = n.reports.find((r) => r.station === d.station),
    revision = (last?.revision ?? 0) + 1;
  return (
    <div className="split">
      <section>
        <small>02 / Field ledger</small>
        <h2>
          {n.reports.length} of {n.sites.length} reported
        </h2>
        {n.sites.length === 0 && "Waiting for a deployment."}
        {n.sites.map((id) => {
          const r = n.reports.find((r) => r.station === id);
          return (
            <div key={id} className="line entry">
              <strong>{id}</strong>
              <span>{r ? r.kind + " · r" + r.revision : "Pending"}</span>
              {r?.kind === "HIT" && (
                <span>
                  {r.start} … {r.end} ms local
                </span>
              )}
            </div>
          );
        })}
        {role === "director" && !at && n.phase === "Live" && (
          <button
            className="primary"
            disabled={blocked || !!n.pending.length}
            onClick={() => write({ action: "seal" })}
          >
            Seal campaign
          </button>
        )}
      </section>
      <aside>
        <h2>Field report</h2>
        {role === "observer" && !at && n.phase === "Live" ? (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (
                await write({
                  action: "report",
                  station: d.station,
                  kind: d.kind,
                  revision,
                  ...(d.kind === "HIT"
                    ? { start: Number(d.start), end: Number(d.end) }
                    : {}),
                })
              )
                save(null);
            }}
          >
            <label>
              Station
              <select
                aria-label="Station"
                value={d.station}
                onChange={(e) => update("station", e.target.value)}
              >
                {opts(n.sites)}
              </select>
            </label>
            <label>
              Observation
              <select
                aria-label="Observation"
                value={d.kind}
                onChange={(e) => update("kind", e.target.value)}
              >
                {opts(["MISS", "HIT", "CLOUD"])}
              </select>
            </label>
            {d.kind === "HIT" &&
              ["start", "end"].map((k) => (
                <label key={k}>
                  Local {k} (ms)
                  <input
                    type="number"
                    min="-60000"
                    max="60000"
                    required
                    value={d[k]}
                    onChange={(e) => update(k, e.target.value)}
                  />
                </label>
              ))}
            <p>
              {draft ? "Private draft · " : ""}Last accepted{" "}
              {last?.kind ?? "none"} · next revision {revision}
            </p>
            <button disabled={blocked} className="primary">
              Submit revision {revision}
            </button>
          </form>
        ) : (
          <p>
            {at || n.phase === "Sealed"
              ? "Read-only record."
              : "Observers can report once the director locks the plan."}
          </p>
        )}
      </aside>
    </div>
  );
}
export function Review({ n, url, at }) {
  const { api } = useContext(Session);
  const [omit, change] = useState(""),
    [error, set] = useState("");
  const { data, error: problem } = useRemote(
    url +
      "/review?at=" +
      n.version +
      (omit === "*" ? "&cloud=1" : "&omit=" + encodeURIComponent(omit)),
  );
  const [prior, pick] = useState("0");
  const past = useRemote(url + "?at=" + prior).data;
  async function download() {
    try {
      const blob = new Blob(
        [JSON.stringify(await api(url + "/export?at=" + n.version), null, 2)],
        { type: "application/json" },
      );
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = url.split("/").pop() + "-v" + n.version + ".json";
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    } catch (e) {
      set(e.message);
    }
  }
  const top = n.posterior[0];
  return (
    <>
      <section>
        <small>
          03 / {n.phase === "Sealed" ? "Publication" : "Provisional"} ·{" "}
          {n.release}
        </small>
        <h2>
          {n.verdict === "Inconclusive"
            ? "Inconclusive"
            : n.verdict + " supported"}{" "}
          · {pct(top.p)}
        </h2>
        <p>
          {top.id} leads among the simulated disks. Centre {top.centre} km ·
          radius {top.radius} km. The radius is a model parameter, not a direct
          measurement. Support requires 80% and two clear readings.
        </p>
        <div className="line controls">
          <label>
            Preview{" "}
            <select
              aria-label="Preview"
              value={omit}
              onChange={(e) => change(e.target.value)}
            >
              <option value="">All readings</option>
              <option value="*">All CLOUD</option>
              {n.reports.map((r) => (
                <option value={r.station} key={r.station}>
                  Omit {r.station}
                </option>
              ))}
            </select>
          </label>
          <label>
            Compare v
            <select value={prior} onChange={(e) => pick(e.target.value)}>
              {opts(Array.from({ length: n.version + 1 }, (_, i) => i))}
            </select>
          </label>
          <button onClick={download}>Export JSON</button>
          <button onClick={() => window.print()}>Print</button>
        </div>
        {error || problem || (
          <p>
            Preview verdict · {data?.verdict ?? "Loading…"}　/　Version {prior}{" "}
            · {past?.verdict}
          </p>
        )}
        {n.posterior.map((b) => (
          <div key={b.id} className="ranking">
            <b>{b.id}</b>
            <span>
              y {b.centre} · r {b.radius} km
            </span>
            <div className="meter">
              <i style={{ width: b.p * 100 + "%" }} />
            </div>
            <strong>{(100 * b.p).toPrecision(5)}%</strong>
            <span>
              Preview {pct(data?.ranking.find((a) => a.id === b.id)?.p)}
            </span>
            <span>
              v{prior} {pct(past?.posterior.find((a) => a.id === b.id)?.p)}
            </span>
          </div>
        ))}
      </section>
      <section>
        <h2>Observed track</h2>
        <Track n={n} top={top} />
        <p>
          Network milliseconds · {top.id} predicted contacts and corrected
          readings
        </p>
        {n.sites.map((id) => {
          const f = top.factors.find((a) => a.station === id),
            r = n.reports.find((a) => a.station === id),
            s = n.world.stations.find((a) => a.id === id);
          return (
            <div key={id} className="entry">
              <strong>
                {id} · y {s.y} km · {r?.kind ?? "Pending"}
              </strong>
              　
              {f?.corrected &&
                f.corrected.start + " … " + f.corrected.end + " ms"}
              <br />
              Prediction {contact(s, top, n.world.speed)}{" "}
              {f && " · log likelihood " + fmt(f.logLikelihood)}
            </div>
          );
        })}
        {data?.effects.map((e) => (
          <p key={e.station}>
            {omit ? "Preview · " : ""}
            {e.description} by {fmt(Math.abs(e.delta))}
          </p>
        ))}
      </section>
    </>
  );
}

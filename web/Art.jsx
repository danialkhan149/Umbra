import React, { useState, useEffect } from "react";
import { pct } from "./state";
const stars = Array.from({ length: 490 }, (_, i) => (
  <circle
    key={i}
    cx={(i * i * 17.01 + 41 * i) % 800}
    cy={(i * 79.321 + i * i * 0.65) % 800}
    r={i % 23 === 0 ? 1.5 : 0.64}
    fill="#fff"
    opacity={0.24 + (i % 7) * 0.095}
  />
));
export function Cover() {
  return (
    <svg
      className="cover"
      viewBox="0 0 800 800"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="sky" x2="0" y2="1">
          <stop stopColor="#091826" />
          <stop offset=".48" stopColor="#284658" />
          <stop offset=".78" stopColor="#ffa56e" />
        </linearGradient>
        <radialGradient id="glow">
          <stop stopColor="#ffe9ab" />
          <stop offset=".48" stopColor="#ff9754" />
          <stop offset=".52" stopColor="#ffc273" stopOpacity=".5" />
          <stop offset="1" stopColor="#ffab70" stopOpacity="0" />
        </radialGradient>
        <filter id="texture">
          <feTurbulence
            baseFrequency=".61"
            numOctaves="3"
            stitchTiles="stitch"
          />
        </filter>
      </defs>
      <rect width="800" height="800" fill="url(#sky)" />
      {stars}
      <g fill="none" stroke="#fff" opacity=".35" strokeWidth=".7">
        <circle cx="405" cy="318" r="211" />
        <circle cx="405" cy="318" r="226" strokeDasharray="1 6" />
        <path d="M-10 474 Q410 358 840 60 M405 80V552" />
      </g>
      <circle cx="405" cy="318" r="256" fill="url(#glow)" />
      <circle cx="405" cy="318" r="124" fill="#ffdb90" />
      <circle cx="401" cy="312" r="122" fill="#11202c" />
      {[0, 1, 2, 3].map((j) => (
        <path
          key={j}
          fill={["#b5755b", "#755361", "#344152", "#102231"][j]}
          d={
            "M0 800 " +
            Array.from(
              { length: 201 },
              (_, i) =>
                "L" +
                i * 4 +
                " " +
                (532 +
                  51 * j +
                  Math.sin(i * 0.044 + j * 5) * 50 +
                  10 * Math.sin(i * 0.22 + j) +
                  4 * Math.cos(i * 2.73) +
                  8 * Math.sin(i * 0.34)),
            ).join(" ") +
            " V800Z"
          }
        />
      ))}
      <g fill="#091824">
        <path d="M0 740L140 673 220 653 275 624 474 625 550 653 800 713V800H0Z" />
        <path d="M333 636V570a65 65 0 0 1 130 0V636Z" />
        <path d="M386 520l66-58 13 14-62 60z" />
        <rect x="326" y="569" width="144" height="5" />
      </g>
      <path
        d="M331 576H466 M413 509Q454 530 454 567"
        stroke="#e6ad80"
        fill="none"
      />
      <path d="M345 600h13m6 0h13m6 0h13" stroke="#ffbe76" strokeWidth="7" />
      <rect width="800" height="800" filter="url(#texture)" opacity=".12" />
    </svg>
  );
}
export function contact(s, h, v) {
  const d = Math.abs(s.y - h.centre);
  if (d >= h.radius) return "MISS";
  const l = Math.sqrt(h.radius ** 2 - d ** 2);
  return (
    Math.round((1000 * (s.x - l)) / v) +
    " … " +
    Math.round((1000 * (s.x + l)) / v) +
    " ms · " +
    ((2000 * l) / v).toPrecision(5) +
    " ms long"
  );
}
export function MapView({ n, h, setH, active, setActive, sites }) {
  const { stations, speed, hypotheses, forecasts } = n.world;
  const [t, time] = useState(0),
    [playing, play] = useState(false);
  const span = Math.max(
    20,
    ...stations.map((s) => Math.abs(s.y)),
    ...hypotheses.map((b) => Math.abs(b.centre) + b.radius),
    ...stations.map((s) => Math.abs(s.x) * 0.8),
  );
  const unit = 206 / span,
    x = (a) => 360 + a * unit,
    y = (a) => 245 - a * unit,
    edge = Math.ceil((320 / unit / speed) * 1000);
  useEffect(() => {
    if (!playing) return;
    let id = setInterval(
      () =>
        time((t) =>
          t >= edge ? -edge : t + Math.max(1, Math.round(edge / 150)),
        ),
      40,
    );
    return () => clearInterval(id);
  }, [playing, edge]);
  const s = stations.find((a) => a.id === active),
    r = n.reports.find((r) => r.station === active);
  return (
    <section className="chart">
      <div className="line">
        <label>
          Disk{" "}
          <select
            aria-label="Candidate disk"
            value={h.id}
            onChange={(e) => setH(e.target.value)}
          >
            {hypotheses.map((b) => (
              <option key={b.id}>{b.id}</option>
            ))}
          </select>
        </label>
        <small>
          R {h.radius} km　·　{speed} km/s
        </small>
      </div>
      <svg
        viewBox="0 0 720 490"
        aria-label="Network map, equal scale in kilometres"
      >
        <defs>
          <pattern
            id="grid"
            x={360}
            y={245}
            patternUnits="userSpaceOnUse"
            width={(unit * span) / 4}
            height={(unit * span) / 4}
          >
            <path
              d={"M0 100V0H100"}
              fill="none"
              stroke="#9cc2cf"
              opacity=".26"
            />
          </pattern>
          <radialGradient id="disk">
            <stop stopColor="#f99863" stopOpacity=".09" />
            <stop offset=".85" stopColor="#ff9965" stopOpacity=".25" />
            <stop offset="1" stopColor="#ff9260" stopOpacity=".58" />
          </radialGradient>
        </defs>
        {stars}
        <rect x="36" y="20" width="650" height="440" fill="url(#grid)" />
        <path d="M36 245H686M360 20V460" stroke="#87a1aa" opacity=".6" />
        <g fill="#b2c9cd" fontSize="13" fontFamily="monospace">
          <text x="570" y="483">
            Along x (km)
          </text>
          <text transform="translate(16,178) rotate(-90)">Across y (km)</text>
          {[-1, -0.5, 0, 0.5, 1].map((v) => (
            <g key={v}>
              <text x={x(v * span)} y="458">
                {+(v * span).toFixed(1)}
              </text>
              <text x="36" y={y(v * span)}>
                {+(v * span).toFixed(1)}
              </text>
            </g>
          ))}
        </g>
        <path
          d={"M0 " + y(h.centre) + "H720"}
          stroke="#ffb578"
          strokeDasharray="6 7"
        />
        <circle
          cx={x((t * speed) / 1000)}
          cy={y(h.centre)}
          r={h.radius * unit}
          fill="url(#disk)"
          stroke="#ffab6d"
          strokeWidth="2"
        />
        {stations.map((s) => (
          <g
            key={s.id}
            transform={"translate(" + x(s.x) + " " + y(s.y) + ")"}
            role="button"
            tabIndex={0}
            aria-label={"Inspect " + s.id}
            onClick={() => setActive(s.id)}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") setActive(s.id);
            }}
          >
            <circle
              r="14"
              fill="transparent"
              stroke={active === s.id ? "#ffaf73" : "none"}
            />
            <circle
              r="6"
              fill={sites.includes(s.id) ? "#ff9563" : "#152735"}
              stroke="#fdf8eb"
              strokeWidth="2"
            />
            <text
              x={s.x > span * 0.8 ? -16 : 16}
              textAnchor={s.x > span * 0.8 ? "end" : "start"}
              y="5"
              fontSize="16"
              fill="white"
              stroke="#132432"
              strokeWidth="4"
              paintOrder="stroke"
            >
              {s.id}
            </text>
          </g>
        ))}
      </svg>
      <div className="line">
        <button onClick={() => play(!playing)}>
          {playing ? "Ⅱ Pause" : "Play"}
        </button>
        <input
          aria-label="Network time in milliseconds"
          type="range"
          min={-edge}
          max={edge}
          value={t}
          onChange={(e) => {
            play(false);
            time(+e.target.value);
          }}
        />
        <button
          onClick={() => {
            play(false);
            time(0);
          }}
        >
          {t} ms ↺
        </button>
      </div>
      <div className="inspect">
        <strong>{s.id}</strong>　{pct(forecasts[s.id])} clear · {s.cost} credits
        · {r?.kind ?? (n.sites.includes(s.id) ? "Pending" : "Off network")}
        <br />
        {h.id} · {contact(s, h, speed)}{" "}
        {r?.kind === "HIT" && " / local " + r.start + " … " + r.end + " ms"}
      </div>
    </section>
  );
}
export function Track({ n, top }) {
  const rows = n.world.stations
    .filter((s) => n.sites.includes(s.id))
    .sort((a, b) => b.y - a.y)
    .map((s) => {
      const r = n.reports.find((a) => a.station === s.id),
        f = top.factors.find((a) => a.station === s.id);
      return { s, r, observed: f?.corrected, expected: f?.prediction };
    });
  const span = Math.max(
    100,
    ...rows.flatMap((row) =>
      [row.expected, row.observed].flatMap((t) =>
        t ? [Math.abs(t.start), Math.abs(t.end)] : [],
      ),
    ),
  );
  const pos = (t) => 50 + (49 * t) / span + "%";
  return (
    <div className="track">
      <p>
        Solid bars show corrected HITs. Dashed bars show {top.id} predictions
        for reported stations.
      </p>
      {rows.map(({ s, r, observed, expected }) => (
        <div key={s.id}>
          <b>{s.id}</b>
          <div className="axis">
            {[observed, expected].map(
              (t, i) =>
                t && (
                  <i
                    key={i}
                    style={{
                      left: pos(t.start),
                      right: pos(-t.end),
                      top: i ? 23 : 7,
                      borderTop: i ? "2px dashed #486274" : "7px solid #ce5926",
                    }}
                  />
                ),
            )}
            {!observed && <small>{r?.kind ?? "Pending"}</small>}
          </div>
        </div>
      ))}
      <div>
        <b>Time</b>
        <div className="line">
          −{span}
          <span>0</span>
          <span>+{span} ms</span>
        </div>
      </div>
    </div>
  );
}

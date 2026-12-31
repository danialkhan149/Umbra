const test = require("node:test"),
  a = require("node:assert/strict");
const {
  sky,
  validate,
  chord,
  prediction,
  search,
  infer,
  calibration,
} = require("../dist/sky");
const { opening, decide, view } = require("../dist/night");
const { review } = require("../dist/compare");
const states = [opening()];
for (const action of require("../data/meridian.json"))
  states.push(
    decide(
      states.at(-1),
      { ...action, version: states.length - 1 },
      action.action === "report" ? "observer" : "director",
    ),
  );
const h = { centre: 0, radius: 1 };
test("tangent", () => a.equal(chord({ x: 0, y: 1 }, h, 8), null));
test("negative half rounds upward", () =>
  a.equal(chord({ x: -2, y: 0 }, h, 2000).start, -1));
test("submillisecond hit", () =>
  a.ok(prediction({ x: 0, y: 0 }, h, 10000).durationMs > 0));
for (const [name, change] of Object.entries({
  duplicate: (w) => (w.stations[1].id = w.stations[0].id),
  humidity: (w) => (w.stations[0].humidity = 101),
  missing: (w) => delete w.stations[0].wind,
  speed: (w) => (w.speed = 0),
  radius: (w) => (w.hypotheses[0].radius = -1),
  weight: (w) => (w.hypotheses[0].weight = Infinity),
  cost: (w) => (w.stations[0].cost = 0),
})) {
  test("reject " + name, () => {
    const w = structuredClone(sky);
    change(w);
    a.throws(() => validate(w));
  });
}
test("all excluded", () =>
  a.throws(() =>
    search(
      sky,
      sky.stations.map((s) => s.id),
    ),
  ));
test("held out only", () => a.equal(calibration().logit.n, 360));
test("early verdict", () => a.equal(review(states[4]).verdict, "Inconclusive"));
test("publication", () =>
  a.ok(Math.abs(view(states[9]).posterior[0].p - 0.99821546919) < 1e-9));
test("subtract clock", () =>
  a.deepEqual(
    review(states[9]).ranking[0].factors.find((f) => f.station === "Gul")
      .corrected,
    { start: -1375, end: 1125 },
  ));
test("cloud preserves prior", () =>
  a.equal(review(states[9], undefined, true).ranking[0].p, 0.22));
test("revision replaces", () => a.equal(states[8].reports.length, 5));
test("early seal", () =>
  a.throws(() =>
    decide(states[3], { version: 3, action: "seal" }, "director"),
  ));
test("immutable", () =>
  a.throws(() =>
    decide(states[9], { version: 9, action: "seal" }, "director"),
  ));
test("extreme evidence", () => {
  const ranking = infer(
    { ...sky, hypotheses: sky.hypotheses.map((h) => ({ ...h, radius: 50 })) },
    [{ station: "Dadu", kind: "HIT", start: 59999, end: 60000 }],
  );
  a.ok(Math.abs(ranking.reduce((n, r) => n + r.p, 0) - 1) < 1e-6);
});
test("seed 17 independent subset oracle", () => {
  let seed = 17;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let run = 0; run < 20; run++) {
    const stations = sky.stations
        .slice(0, 6)
        .map((s) => ({ ...s, y: rnd() * 30 - 15 })),
      forecasts = Object.fromEntries(stations.map((s) => [s.id, rnd()]));
    const w = { ...sky, stations, forecasts, limit: 3, budget: 9 };
    const all = [];
    for (let mask = 1; mask < 64; mask++) {
      const set = stations.filter((s, i) => mask & (1 << i)),
        cost = set.reduce((n, s) => n + s.cost, 0);
      if (set.length > 3 || cost > 9) continue;
      let score = 0;
      for (const x of sky.hypotheses)
        for (const y of sky.hypotheses)
          if (x.id < y.id) {
            let fail = 1;
            for (const zone of new Set(set.map((s) => s.zone))) {
              const q = set
                .filter(
                  (s) =>
                    s.zone === zone &&
                    Math.abs(s.y - x.centre) < x.radius !==
                      Math.abs(s.y - y.centre) < y.radius,
                )
                .map((s) => forecasts[s.id]);
              fail *= 1 - Math.max(0, ...q);
            }
            score += ((1 - fail) * x.weight * y.weight) / 10000;
          }
      all.push({ score, cost, ids: set.map((s) => s.id).sort() });
    }
    const max = Math.max(...all.map((p) => p.score)),
      best = all
        .filter((p) => max - p.score <= 1e-9)
        .sort(
          (x, y) =>
            x.cost - y.cost ||
            x.ids.length - y.ids.length ||
            x.ids.join().localeCompare(y.ids.join()),
        )[0];
    const answer = search(w);
    a.deepEqual(answer.sites, best.ids);
    a.ok(Math.abs(answer.score - best.score) < 1e-12);
  }
});
test("Meridian revision 2 leaves the earlier cloudy observation intact", () => {
  const gul = (s) => s.reports.find((r) => r.station === "Gul");
  a.equal(gul(states[7]).kind, "CLOUD");
  a.equal(gul(states[8]).kind, "HIT");
  a.equal(gul(states[8]).revision, 2);
  a.equal(states[8].reports.filter((r) => r.station === "Gul").length, 1);
});
test("A missed revision must not alter the live campaign", () => {
  const before = structuredClone(states[7]);
  a.throws(
    () =>
      decide(
        states[7],
        {
          action: "report",
          station: "Gul",
          kind: "MISS",
          revision: 3,
          version: 7,
        },
        "observer",
      ),
    /Revision conflict/,
  );
  a.deepEqual(states[7], before);
});

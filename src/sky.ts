import { readFileSync } from "node:fs";
import { BadRequestException } from "@nestjs/common";
export type Station = {
  id: string;
  x: number;
  y: number;
  zone: string;
  cost: number;
  clock: number;
  cloud: number;
  humidity: number;
  wind: number;
};
export type Body = {
  id: string;
  centre: number;
  radius: number;
  weight: number;
};
export type Sky = {
  forecasts?: Record<string, number>;
  speed: number;
  budget: number;
  limit: number;
  stations: Station[];
  hypotheses: Body[];
};
export type Report = {
  station: string;
  kind: "HIT" | "MISS" | "CLOUD";
  start?: number;
  end?: number;
  revision: number;
};
export const read = (name: string) =>
  JSON.parse(readFileSync("data/" + name + ".json", "utf8"));
const weather = require("../data/weather.cjs");
export const model = read("model");
export function probability(s: Station): number {
  return weather.predict(s, model);
}
export function validate(w: Sky) {
  const check = (ok: boolean, label: string) => {
    if (!ok) throw new BadRequestException("Invalid " + label);
  };
  check(Number.isFinite(w?.speed) && w.speed > 0, "speed");
  check(Number.isFinite(w.budget) && w.budget > 0, "budget");
  check(Number.isInteger(w.limit) && w.limit >= 1 && w.limit <= 6, "limit");
  for (const [items, min, max, label] of [
    [w.stations, 6, 18, "station"],
    [w.hypotheses, 3, 10, "disk"],
  ] as const) {
    check(
      Array.isArray(items) && items.length >= min && items.length <= max,
      label + " count",
    );
    const seen = new Set();
    for (const item of items) {
      check(
        typeof item?.id === "string" && !!item.id.trim() && !seen.has(item.id),
        label + " identifier " + item?.id,
      );
      seen.add(item.id);
    }
  }
  for (const s of w.stations) {
    for (const k of [
      "x",
      "y",
      "cost",
      "clock",
      "cloud",
      "humidity",
      "wind",
    ] as const)
      check(Number.isFinite(s[k]), s.id + " " + k);
    check(s.cost > 0, s.id + " cost");
    check(typeof s.zone === "string" && !!s.zone.trim(), s.id + " zone");
    for (const k of ["cloud", "humidity"] as const)
      check(s[k] >= 0 && s[k] <= 100, s.id + " " + k);
    check(s.wind >= 0, s.id + " wind");
  }
  check(
    w.stations.some((s) => s.cost <= w.budget),
    "budget: no affordable site",
  );
  for (const h of w.hypotheses) {
    check(Number.isFinite(h.centre), h.id + " centre");
    for (const k of ["radius", "weight"] as const)
      check(Number.isFinite(h[k]) && h[k] > 0, h.id + " " + k);
  }
  return w;
}
export const sky = validate(read("sky"));
export const forecast = (w: Sky, s: Station) =>
  w.forecasts?.[s.id] ?? probability(s);
export function calibration(station?: string, zone?: string) {
  const rows = read("nights").filter(
    (r: any) =>
      r.night > 90 &&
      (!station || station === r.id) &&
      (!zone || sky.stations.some((s) => s.id === r.id && s.zone === zone)),
  );
  return weather.measure(rows, model);
}
export function chord(s: Station, h: Body, v: number) {
  const d = Math.abs(s.y - h.centre);
  if (d >= h.radius) return null;
  const half = Math.sqrt(h.radius ** 2 - d ** 2);
  return {
    start: Math.round((1000 * (s.x - half)) / v),
    end: Math.round((1000 * (s.x + half)) / v),
  };
}
export function prediction(s: Station, h: Body, v: number) {
  const c = chord(s, h, v);
  return (
    c && {
      ...c,
      durationMs: (2000 * Math.sqrt(h.radius ** 2 - (s.y - h.centre) ** 2)) / v,
    }
  );
}
export const ascii = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
function scorer(w: Sky) {
  const total = w.hypotheses.reduce((n, h) => n + h.weight, 0);
  const pairs = w.hypotheses.flatMap((a) =>
    w.hypotheses
      .filter((b) => a.id < b.id)
      .map((b) => ({
        left: a.id,
        right: b.id,
        weight: (a.weight / total) * (b.weight / total),
        sites: new Set(
          w.stations
            .filter((s) => !!chord(s, a, w.speed) !== !!chord(s, b, w.speed))
            .map((s) => s.id),
        ),
      })),
  );
  const q = new Map(w.stations.map((s) => [s, forecast(w, s)]));
  return (sites: Station[], detail: boolean) => {
    let score = 0;
    const breakdown: {
      left: string;
      right: string;
      sites: string[];
      zones: Record<string, number>;
      p: number;
      gain: number;
    }[] = [];
    for (const pair of pairs) {
      const zones = new Map<string, number>();
      for (const s of sites)
        if (pair.sites.has(s.id))
          zones.set(s.zone, Math.max(zones.get(s.zone) ?? 0, q.get(s)!));
      let miss = 1;
      for (const m of zones.values()) miss *= 1 - m;
      const p = 1 - miss,
        gain = p * pair.weight;
      score += gain;
      if (detail)
        breakdown.push({
          left: pair.left,
          right: pair.right,
          sites: sites.map((s) => s.id).filter((id) => pair.sites.has(id)),
          zones: Object.fromEntries(zones),
          p,
          gain,
        });
    }
    return { score, pairs: breakdown };
  };
}
export function evaluate(w: Sky, ids: string[]) {
  const sites = w.stations
    .filter((s) => ids.includes(s.id))
    .sort((a, b) => ascii(a.id, b.id));
  const cost = sites.reduce((n, s) => n + s.cost, 0);
  if (
    !sites.length ||
    sites.length !== ids.length ||
    cost > w.budget ||
    sites.length > w.limit
  )
    throw new BadRequestException("Invalid deployment");
  return {
    sites: sites.map((s) => s.id),
    cost,
    unused: w.budget - cost,
    ...scorer(w)(sites, true),
  };
}
export function search(w: Sky, excluded: string[] = []) {
  const pool = w.stations
    .filter((s) => !excluded.includes(s.id))
    .sort((a, b) => ascii(a.id, b.id));
  const score = scorer(w),
    plans: { ids: string[]; cost: number; score: number }[] = [];
  let max = 0;
  function visit(i: number, sites: Station[], cost: number) {
    if (sites.length) {
      const value = score(sites, false).score;
      max = Math.max(max, value);
      plans.push({ ids: sites.map((s) => s.id), cost, score: value });
    }
    if (sites.length === w.limit) return;
    for (let j = i; j < pool.length; j++)
      if (cost + pool[j].cost <= w.budget)
        visit(j + 1, [...sites, pool[j]], cost + pool[j].cost);
  }
  visit(0, [], 0);
  // Depth-first traversal of the sorted pool already resolves equal-length ASCII ties.
  const best = plans
    .filter((p) => max - p.score <= 1e-9)
    .sort((a, b) => a.cost - b.cost || a.ids.length - b.ids.length)[0];
  if (!best)
    throw new BadRequestException("No affordable deployment after exclusions");
  return {
    ...evaluate(w, best.ids),
    examined: plans.length,
    forecasts: Object.fromEntries(pool.map((s) => [s.id, forecast(w, s)])),
  };
}
export function infer(w: Sky, reports: Report[]) {
  const total = w.hypotheses.reduce((n, h) => n + h.weight, 0);
  const rows = w.hypotheses.map((h) => {
    let log = Math.log(h.weight);
    const factors = reports.map((r) => {
      const s = w.stations.find((s) => s.id === r.station)!,
        pred = prediction(s, h, w.speed);
      const corrected =
        r.kind === "HIT"
          ? { start: r.start! - s.clock, end: r.end! - s.clock }
          : null;
      let f = 0;
      if (corrected && pred)
        f =
          Math.log(0.98) -
          ((corrected.start - pred.start) ** 2 +
            (corrected.end - pred.end) ** 2) /
            80000;
      else if (corrected) f = Math.log(0.02);
      else if (r.kind === "MISS") f = Math.log(pred ? 0.02 : 0.98);
      log += f;
      return {
        station: r.station,
        clock: s.clock,
        corrected,
        prediction: pred,
        logLikelihood: f,
        likelihood: Math.exp(f),
      };
    });
    return { ...h, prior: h.weight / total, log, factors };
  });
  const max = Math.max(...rows.map((h) => h.log)),
    sum = rows.reduce((a, h) => a + Math.exp(h.log - max), 0);
  return rows
    .map((h) => ({
      ...h,
      p: reports.every((r) => r.kind === "CLOUD")
        ? h.prior
        : Math.exp(h.log - max) / sum,
    }))
    .sort((a, b) => b.p - a.p || ascii(a.id, b.id));
}

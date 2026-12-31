import { BadRequestException } from "@nestjs/common";
import { ascii, evaluate, probability, search, sky, infer, model } from "./sky";
import { State } from "./night";
type Plan = ReturnType<typeof evaluate>;
function changes(base: Plan, p: Plan) {
  return {
    credits: p.cost - base.cost,
    score: p.score - base.score,
    pairs: p.pairs
      .map((pair, i) => ({
        left: pair.left,
        right: pair.right,
        delta: pair.gain - base.pairs[i].gain,
      }))
      .sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta)),
  };
}
export function compare(exclude: string[], extra: number, manual?: string[]) {
  if (![0, 1].includes(extra))
    throw new BadRequestException("Invalid budget adjustment");
  const world = { ...sky, budget: sky.budget + extra };
  function policy(min: number) {
    let left = world.budget;
    const ids: string[] = [];
    for (const s of [...world.stations].sort(
      (a, b) => probability(b) - probability(a) || ascii(a.id, b.id),
    )) {
      if (ids.length === world.limit) break;
      if (exclude.includes(s.id) || s.cost > left || probability(s) <= min)
        continue;
      ids.push(s.id);
      left -= s.cost;
    }
    return ids.length ? evaluate(world, ids) : null;
  }
  const original = search(sky),
    optimum = search(world, exclude),
    greedy = policy(-1)!,
    threshold = policy(0.7);
  const constant = search(
    {
      ...world,
      forecasts: Object.fromEntries(
        world.stations.map((s) => [s.id, model.constant]),
      ),
    },
    exclude,
  );
  const plan = manual ? evaluate(world, manual) : null;
  if (plan?.sites.some((id) => exclude.includes(id)))
    throw new BadRequestException("Excluded station");
  return {
    model: model.version,
    budget: world.budget,
    original,
    optimum,
    greedy,
    threshold,
    constant,
    manual: plan,
    difference: optimum.score - greedy.score,
    change: changes(original, optimum),
    manualChange: plan && changes(optimum, plan),
  };
}
export function review(s: State, omit?: string, cloud = false) {
  if (omit && !s.reports.some((r) => r.station === omit))
    throw new BadRequestException("Unknown observation");
  const reports = s.reports
    .filter((r) => r.station !== omit)
    .map((r) =>
      cloud
        ? { station: r.station, kind: "CLOUD" as const, revision: r.revision }
        : r,
    );
  const ranking = infer(s.world, reports);
  const clear = reports.filter((r) => r.kind !== "CLOUD").length;
  const leader = ranking[0];
  const effects = reports.map((r) => {
    const without = infer(
      s.world,
      reports.filter((a) => a !== r),
    );
    const delta = leader.p - without.find((h) => h.id === leader.id)!.p;
    return {
      station: r.station,
      delta,
      description:
        r.station +
        (delta > 0
          ? " increases "
          : delta < 0
            ? " reduces "
            : " leaves unchanged ") +
        leader.id +
        " probability",
    };
  });
  return {
    ranking,
    clear,
    effects,
    verdict: clear >= 2 && leader.p >= 0.8 ? leader.id : "Inconclusive",
  };
}

const { sky, search, evaluate, validate } = require("../dist/sky");
const small = validate({
  ...sky,
  limit: 2,
  budget: 2,
  hypotheses: sky.hypotheses.slice(0, 3),
  stations: sky.stations.slice(0, 6).map((s, i) => ({
    ...s,
    cost: 1,
    zone: "W",
    y: [-13.5, -11, 15, 16, 17, 18][i],
  })),
});
function enumerate(w) {
  const plans = [];
  for (let i = 1; i < 64; i++) {
    const ids = w.stations.filter((s, j) => i & (1 << j)).map((s) => s.id);
    if (ids.length <= 2) {
      const { score } = evaluate(w, ids);
      plans.push({ ids, score });
    }
  }
  return { catalogue: w, plans, best: search(w) };
}
const split = structuredClone(small);
split.stations[1].zone = "E";
const largest = validate({
  ...sky,
  limit: 6,
  budget: 18,
  stations: Array.from({ length: 18 }, (_, i) => ({
    ...sky.stations[i % 12],
    id: "s" + i,
    cost: 1,
  })),
  hypotheses: Array.from({ length: 10 }, (_, i) => ({
    ...sky.hypotheses[i % 7],
    id: "h" + i,
  })),
});
const start = performance.now();
const { examined, score } = search(largest);
console.log(
  JSON.stringify(
    {
      largest: { examined, score, ms: performance.now() - start },
      shared: enumerate(small),
      split: enumerate(split),
    },
    null,
    2,
  ),
);

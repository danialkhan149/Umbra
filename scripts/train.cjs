const rows = require("../data/nights.json"),
  { features, bin, predict, measure, mean } = require("../data/weather.cjs");
const fit = rows.filter((r) => r.night <= 75);
const m = {
  features: ["1", "cloud/100", "humidity/100", "wind/25"],
  split: ["1-75", "76-90", "91-120"],
  seed: null,
  command: "npm run train",
  trainingRows: fit.length,
  constant: mean(fit.map((r) => r.usable)),
  w: [0, 0, 0, 0],
  table: Array.from(
    { length: 5 },
    (_, i) => mean(fit.filter((r) => bin(r) === i).map((r) => r.usable)) ?? 0.5,
  ),
};
for (let epoch = 0; epoch < 160; epoch++)
  for (const r of fit) {
    const delta = r.usable - predict(r, m, "logit");
    features(r).forEach((v, i) => (m.w[i] += 0.025 * v * delta));
  }
const dev = measure(
  rows.filter((r) => r.night > 75 && r.night <= 90),
  m,
);
m.development = Object.fromEntries(
  Object.entries(dev).map(([k, v]) => [k, v.brier]),
);
m.selected = Object.keys(dev).sort((a, b) => dev[a].brier - dev[b].brier)[0];
m.version =
  m.selected +
  "-2-" +
  require("node:crypto")
    .createHash("sha256")
    .update(JSON.stringify(m))
    .digest("hex")
    .slice(0, 12);
require("fs").writeFileSync("data/model.json", JSON.stringify(m, null, 2));
console.log(m.development, m.version);

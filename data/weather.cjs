const features = (s) => [1, s.cloud / 100, s.humidity / 100, s.wind / 25];
const bin = (s) => Math.min(4, Math.floor(s.cloud / 20));
function predict(s, m, name = m.selected) {
  if (name === "constant") return m.constant;
  if (name === "table") return m.table[bin(s)];
  return (
    1 / (1 + Math.exp(-features(s).reduce((a, v, i) => a + v * m.w[i], 0)))
  );
}
const mean = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : null);
function measure(rows, m) {
  return Object.fromEntries(
    ["constant", "logit", "table"].map((name) => {
      const data = rows.map((s) => ({ p: predict(s, m, name), y: s.usable }));
      const stats = (a) => ({
        n: a.length,
        predicted: mean(a.map((s) => s.p)),
        observed: mean(a.map((s) => s.y)),
      });
      return [
        name,
        {
          ...stats(data),
          brier: mean(data.map((s) => (s.p - s.y) ** 2)),
          bands: Array.from({ length: 5 }, (_, i) => ({
            lower: i / 5,
            ...stats(
              data.filter((s) => Math.min(4, Math.floor(5 * s.p)) === i),
            ),
          })),
        },
      ];
    }),
  );
}
module.exports = { features, bin, predict, measure, mean };

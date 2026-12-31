const { login } = require("./rehearsal.cjs");
const base = process.env.BASE_URL || "http://127.0.0.1:3000";
const nodes = [base, process.env.SECOND_URL || base];
async function run() {
  const token = await login("director"),
    prefix = "load-" + Date.now() + "-",
    samples = [];
  const headers = {
    Authorization: "Bearer " + token,
    "Content-Type": "application/json",
  };
  async function call(i, write, warm = false) {
    const id = prefix + (write ? i / 10 : i % 10);
    const start = performance.now();
    let status = 0,
      node = null;
    try {
      const r = await fetch(
        nodes[(i + Math.floor(i / 10)) % 2] + "/api/night/" + id,
        {
          headers,
          signal: AbortSignal.timeout(5000),
          method: write ? "POST" : "GET",
          body: write
            ? JSON.stringify({
                key: "plan-" + i,
                version: 0,
                action: "plan",
                sites: ["Bannu"],
              })
            : undefined,
        },
      );
      await r.json();
      status = r.status;
      node = r.headers.get("x-node");
    } catch {}
    if (!warm)
      samples.push({
        i,
        id,
        write,
        status,
        node,
        ms: performance.now() - start,
      });
  }
  for (let i = 0; i < 100; i++) await call(i, false, true);
  const start = performance.now();
  let n = 0;
  await Promise.all(
    Array.from({ length: 20 }, async () => {
      while (n < 1000) {
        const i = n++;
        await call(i, i % 10 === 0);
      }
    }),
  );
  const seconds = (performance.now() - start) / 1000;
  function stats(a) {
    const sorted = a
      .filter((s) => s.status >= 200 && s.status < 300)
      .map((s) => s.ms)
      .sort((x, y) => x - y);
    return {
      count: a.length,
      errors: a.length - sorted.length,
      p50: sorted[Math.ceil(sorted.length * 0.5) - 1],
      p95: sorted[Math.ceil(sorted.length * 0.95) - 1],
    };
  }
  const missing = [];
  for (const s of samples.filter((s) => s.write)) {
    const r = await fetch(base + "/api/night/" + s.id + "/events", { headers });
    const rows = await r.json();
    if (rows.length !== 1 || rows[0].key !== "plan-" + s.i) missing.push(s.i);
  }
  const summary = {
    cpu: require("os").cpus()[0].model,
    seconds,
    ops: 1000 / seconds,
    reads: stats(samples.filter((s) => !s.write)),
    writes: stats(samples.filter((s) => s.write)),
    missing,
    nodes: Object.fromEntries(
      [...new Set(samples.map((s) => s.node))].map((k) => [
        k,
        samples.filter((s) => s.node === k).length,
      ]),
    ),
  };
  console.log(JSON.stringify({ summary, samples }, null, 2));
  if (missing.length || summary.reads.errors || summary.writes.errors)
    process.exitCode = 1;
}
run();

const { login, request } = require("./rehearsal.cjs");
async function run() {
  const token = await login("director");
  const name = "cache-" + Date.now(),
    path = "api/night/" + name;
  const cmd = { key: "plan", action: "plan", sites: ["Bannu"], version: 0 };
  await request(path, token, cmd);
  for (const step of ["cold", "warm", "after lock"]) {
    if (step === "after lock")
      await request(path, token, { key: "lock", action: "lock", version: 1 });
    const t = performance.now();
    const state = await request(path, token);
    console.log(name, step, state.version, performance.now() - t);
    const res = await fetch(
      (process.env.BASE_URL || "http://127.0.0.1:3000") + "/metrics",
    );
    console.log(
      (await res.text())
        .split("\n")
        .filter((line) => line.startsWith("umbra_cache_reads_total")),
    );
  }
}
run();

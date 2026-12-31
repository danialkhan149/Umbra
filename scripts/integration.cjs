const { login } = require("./rehearsal.cjs"),
  a = require("node:assert/strict");
async function run() {
  const east = process.env.BASE_URL || "http://127.0.0.1:3000",
    west = process.env.SECOND_URL || east;
  const d = await login("director"),
    o = await login("observer"),
    r = await login("analyst");
  const path = "/api/night/test-" + Date.now();
  async function send(node, token, body, status, suffix = "") {
    const res = await fetch(node + path + suffix, {
      method: body ? "POST" : "GET",
      headers: {
        Authorization: "Bearer " + token,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
    });
    const data = await res.json();
    console.log(
      res.headers.get("x-node"),
      res.status,
      body?.key || suffix || "live",
      data.version ?? data.message,
    );
    if (status) a.equal(res.status, status);
    return { status: res.status, data };
  }
  const plan = {
    key: "first",
    version: 0,
    action: "plan",
    sites: ["Bannu", "Dadu"],
  };
  await send(east, "", undefined, 401);
  await send(east, r, plan, 403);
  await send(east, d, { ...plan, start: 12 }, 400);
  await send(east, d, { ...plan, bad: 1 }, 400);
  const pair = await Promise.all([
    send(east, d, plan),
    send(west, d, { ...plan, key: "other" }),
  ]);
  a.deepEqual(pair.map((x) => x.status).sort(), [201, 409]);
  const winner = pair[0].status === 201 ? plan : { ...plan, key: "other" };
  await send(east, d, { action: "lock", version: 1, key: "lock" }, 201);
  const replay = await send(
    west,
    d,
    { ...winner, sites: ["Dadu", "Bannu"] },
    201,
  );
  a.deepEqual(replay.data, pair.find((p) => p.status === 201).data);
  await send(west, d, { ...winner, sites: ["Bannu"] }, 409);
  const report = {
    key: "reading",
    version: 2,
    station: "Dadu",
    kind: "MISS",
    action: "report",
    revision: 1,
  };
  await send(east, o, { ...report, revision: 2 }, 409);
  await send(east, o, { ...report, kind: "HIT", start: 4, end: 4 }, 400);
  await send(east, o, { ...report, start: null }, 400);
  for (const node of [west, east])
    a.equal((await send(node, r, undefined, 200)).data.version, 2);
  await send(west, o, report, 201);
  for (const node of [east, west])
    for (const v of [3, 0, 1, 3])
      a.equal(
        (await send(node, r, undefined, 200, v === 3 ? "" : "?at=" + v)).data
          .version,
        v,
      );
  await send(east, r, undefined, 400, "?at=4");
  a.equal((await send(west, r, undefined, 200, "/events")).data.length, 3);
  console.log("PASS");
}
run();

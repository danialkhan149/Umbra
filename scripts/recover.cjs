const { login, request } = require("./rehearsal.cjs");
const assert = require("node:assert/strict");
async function recover() {
  const { samples } = JSON.parse(require("fs").readFileSync(process.argv[2]));
  const d = await login("director");
  for (const { i, id, write, status } of samples) {
    if (!write || status === 201) continue;
    const path = "api/night/" + id;
    const key = "plan-" + i;
    const before = await request(path + "/events", d);
    const state = await request(path, d, {
      key,
      version: 0,
      action: "plan",
      sites: ["Bannu"],
    });
    const after = await request(path + "/events", d);
    assert.equal(after.length, 1);
    assert.equal(after[0].key, key);
    console.log(
      id,
      key,
      "before",
      before.length,
      "after",
      after.length,
      "version",
      state.version,
    );
  }
}
recover();

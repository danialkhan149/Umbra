const { opening, decide, view } = require("../dist/night");
const { review } = require("../dist/compare");
const assert = require("node:assert/strict");
const data = JSON.parse(require("fs").readFileSync(process.argv[2], "utf8"));
const rows = data.events ?? data,
  cut = Number(process.argv[3] ?? rows.length);
if (!Number.isSafeInteger(cut) || cut < 0 || cut > rows.length)
  throw Error("Unknown decision");
const initial = rows[0]?.snapshot ?? data.state ?? opening();
const { world, model, catalogue, release } = initial;
let state = { ...opening(), world, model, catalogue, release };
const plain = (x) => JSON.parse(JSON.stringify(x));
for (const e of rows.slice(0, cut)) {
  try {
    assert.equal(e.version, state.version + 1);
    assert.equal(e.campaign, data.campaign ?? rows[0].campaign);
    assert.equal(e.key, e.command.key);
    state = decide(state, e.command, e.actor);
    assert.deepEqual(plain(state), e.snapshot);
    if (e.response) assert.deepEqual(plain(view(state)), e.response);
  } catch (err) {
    throw Error(
      "Divergence at version " + e.version + ": " + err.message.slice(0, 250),
    );
  }
}
if (data.state && cut === rows.length) {
  assert.deepEqual(plain(view(state)), data.state);
  assert.deepEqual(plain(review(state)), data.review);
}
console.log(
  JSON.stringify(
    {
      campaign: data.campaign ?? rows[0]?.campaign,
      version: cut,
      phase: state.phase,
      ...review(state),
    },
    null,
    2,
  ),
);

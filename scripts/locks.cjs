const { Client } = require("pg");
const assert = require("node:assert/strict");
async function run() {
  const [a, b] = [1, 2].map(
    () => new Client({ connectionString: process.env.DATABASE_URL }),
  );
  await Promise.all([a.connect(), b.connect()]);
  try {
    await a.query(
      "BEGIN; SELECT pg_advisory_xact_lock(hashtext('test-lock-a'))",
    );
    await b.query(
      "SET lock_timeout='300ms'; SELECT pg_advisory_xact_lock(hashtext('test-lock-b'))",
    );
    console.log("Independent campaign proceeded");
    const t = performance.now();
    await assert.rejects(
      b.query("SELECT pg_advisory_xact_lock(hashtext('test-lock-a'))"),
      { code: "55P03" },
    );
    console.log("Same campaign timed out after", performance.now() - t, "ms");
    await a.query("ROLLBACK");
    await b.query("SELECT pg_advisory_xact_lock(hashtext('test-lock-a'))");
    console.log("Acquired after release");
  } finally {
    await a.end();
    await b.end();
  }
}
run();

// RL-12: roll log writes back off on failure and log one error; reads skip old days and run in parallel.
import { test } from "node:test";
import assert from "node:assert/strict";
import { setup } from "./helpers/env.mjs";

let env = setup();
const log = await import("../scripts/log.mjs");
let timers;

/** Fresh world, and setTimeout records each delay instead of waiting; node:test puts it back after the test. */
function fresh(t) {
  env = setup();
  timers = [];
  t.mock.method(globalThis, "setTimeout", (fn, ms) => { timers.push(ms); return { ms }; });
}

const roll = { total: 3, formula: "1d20", terms: [], options: { rollLessons: { v: 2, k: "check", i: [] } } };

test("failed writes log one error and wait longer each time", async t => {
  fresh(t);
  const FP = foundry.applications.apps.FilePicker.implementation;
  FP.upload = async () => { throw new Error("no permission"); };
  log.logMessage({ id: "m1", rolls: [roll], speaker: {} });
  for (let i = 0; i < 4; i++) await log.flushLog();
  const errors = env.logged.filter(l => l.level === "error");
  assert.equal(errors.length, 1);
  assert.deepEqual(timers, [30000, 60000, 120000, 240000, 480000]);
  FP.upload = async (src, dir, file) => { env.uploads.push({ dir, name: file.name, body: JSON.parse(await file.text()) }); return {}; };
  assert.equal(await log.flushLog(), 1);
  assert.equal(env.uploads[0].body[0].message, "m1");
  assert.ok(env.logged.some(l => l.level === "info" && /works again/.test(l.msg)));
});

test("test bench rolls are marked qa", async t => {
  fresh(t);
  log.logMessage({ id: "q1", rolls: [roll], speaker: {}, flags: { "roll-lessons": { qa: true } } });
  await log.flushLog();
  assert.equal(env.uploads.at(-1).body[0].qa, true);
});

test("since skips older day folders without listing them, and reads keep file order", async t => {
  fresh(t);
  const FP = foundry.applications.apps.FilePicker.implementation;
  const browsed = [];
  FP.browse = async (src, path) => {
    browsed.push(path);
    if (path === "roll-lessons-logs") return { files: ["roll-lessons-logs/2026-11-01.json"], dirs: ["roll-lessons-logs/2026-11-30", "roll-lessons-logs/2026-12-02", "roll-lessons-logs/2026-12-01"] };
    return { files: [`${path}/000000-000.json`, `${path}/000001-000.json`], dirs: [] };
  };
  globalThis.fetch = async url => ({ ok: true, json: async () => [{ t: url.split("?")[0] }] });
  const files = await log.listLogFiles({ since: "2026-12-01" });
  assert.deepEqual(files, ["roll-lessons-logs/2026-12-01/000000-000.json", "roll-lessons-logs/2026-12-01/000001-000.json", "roll-lessons-logs/2026-12-02/000000-000.json", "roll-lessons-logs/2026-12-02/000001-000.json"]);
  assert.ok(!browsed.includes("roll-lessons-logs/2026-11-30"));
  const entries = await log.readAllLogs({ since: "2026-12-01" });
  assert.deepEqual(entries.map(e => e._file), files);
  assert.equal((await log.listLogFiles()).length, 7);
});

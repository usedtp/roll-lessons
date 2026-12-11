// RL-13: a report that was not kept must never be told as saved. Only logged, sent and queued mean it was kept.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { setup } from "./helpers/env.mjs";

const lang = JSON.parse(fs.readFileSync(new URL("../lang/en.json", import.meta.url), "utf8")).ROLLLESSONS;
const env = setup();
const { sendReport } = await import("../scripts/report.mjs");
const { log } = await import("../scripts/diag.mjs");
game.i18n.localize = k => lang.report[k.split(".").pop()] ?? k;

/** What the player is told when the logger answers `outcome`. Outcomes the kit cannot set replace report() for that call. */
async function told(outcome) {
  env.notes.length = 0;
  const stub = log();
  const kitReport = stub.report;
  if (["logged", "sent", "queued", "rejected"].includes(outcome)) env.setReportOutcome(outcome);
  else stub.report = async () => outcome;
  try { await sendReport("error", { panel: null }, {}); } finally { stub.report = kitReport; }
  return env.notes.map(n => [n.type, n.message]);
}

test("a logged report says it was saved", async () => {
  assert.deepEqual(await told("logged"), [["info", lang.report.logged]]);
});

test("a sent or queued report says where it went", async () => {
  assert.deepEqual(await told("sent"), [["info", lang.report.sent]]);
  assert.deepEqual(await told("queued"), [["info", lang.report.queued]]);
});

test("a refused report says it was refused, not saved", async () => {
  assert.deepEqual(await told("rejected"), [["warning", lang.report.rejected]]);
});

test("an unsaved, limited or missing answer says it was not saved", async () => {
  assert.deepEqual(await told("not-saved"), [["warning", lang.report.notSaved]]);
  assert.deepEqual(await told("limited"), [["warning", lang.report.notSent]]);
  assert.deepEqual(await told(undefined), [["warning", lang.report.notSent]]);
});

test("without usedtp Logger the adapter reports not-saved", async () => {
  const kit = globalThis.UsedtpLogger;
  delete globalThis.UsedtpLogger;
  try { assert.equal(await log().report("error", {}), "not-saved"); } finally { globalThis.UsedtpLogger = kit; }
});

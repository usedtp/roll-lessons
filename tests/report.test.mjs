// RL-13: a report that was not kept must never be told as saved.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { setup } from "./helpers/env.mjs";

const env = setup();
const lang = JSON.parse(fs.readFileSync(new URL("../lang/en.json", import.meta.url), "utf8")).ROLLLESSONS;
const { sendReport } = await import("../scripts/report.mjs");

async function told(outcome) {
  const said = [];
  game.i18n.localize = k => lang.report[k.split(".").pop()] ?? k;
  ui.notifications = { info: m => said.push(["info", m]), warn: m => said.push(["warn", m]) };
  globalThis.UsedtpLogger = { forModule: () => ({ report: async () => outcome }) };
  await sendReport("error", { panel: null }, {});
  return said;
}

test("kept reports say where they went", async () => {
  assert.deepEqual(await told("queued"), [["info", lang.report.queued]]);
  assert.deepEqual(await told("sent"), [["info", lang.report.sent]]);
});

test("a refused, unsaved or failed report says it was not saved", async () => {
  assert.deepEqual(await told("rejected"), [["warn", lang.report.rejected]]);
  assert.deepEqual(await told("not-saved"), [["warn", lang.report.notSaved]]);
  assert.deepEqual(await told(undefined), [["warn", lang.report.notSent]]);
  assert.deepEqual(await told("limited"), [["warn", lang.report.notSent]]);
});

test("without usedtp Logger the adapter reports not-saved", async () => {
  delete globalThis.UsedtpLogger;
  const { log } = await import("../scripts/diag.mjs");
  assert.equal(await log().report("error", {}), "not-saved");
  assert.ok(env);
});

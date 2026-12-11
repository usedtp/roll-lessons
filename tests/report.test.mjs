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

// The Error and Unclear buttons under a panel: the dialog lists the panel's rows, and only ticked rows are sent.
const { installDom } = await import("./helpers/dom.mjs");
const { reportBar } = await import("../scripts/report.mjs");

/** A panel with two rows, as render.mjs builds them. */
function panel() {
  const p = document.createElement("div");
  for (const [v, label] of [["+3", "Strength modifier"], ["-1d4", "Penalty"]]) {
    const r = document.createElement("div");
    r.className = "rl-row";
    const a = document.createElement("span"); a.className = "rl-value"; a.textContent = v;
    const b = document.createElement("span"); b.className = "rl-label"; b.textContent = label;
    r.append(a, b);
    p.append(r);
  }
  return p;
}
const press = async (bar, category) => { bar.querySelector(`.rl-report-${category}`).click(); await env.settle(); };
const reports = () => env.logged.filter(l => l.level === "report");

test("the Unclear button sends the ticked rows and the comment as an unclear report", async () => {
  installDom();
  env.setReportOutcome("logged");
  const before = reports().length;
  env.dialogAnswer = dialog => {
    assert.match(dialog.content, /\+3 Strength modifier/);
    assert.match(dialog.content, /-1d4 Penalty/);
    // The ok callback reads the form: the second row ticked and a comment typed.
    const form = { elements: { row1: { checked: true }, comment: { value: "why minus?" } } };
    return dialog.ok.callback({}, { form });
  };
  const bar = reportBar({ message: { id: "m1" }, index: 0, roll: { formula: "1d20 + 3", total: 9 }, L: { k: "save" }, panel: panel() });
  await press(bar, "unclear");
  const sent = reports().slice(before);
  assert.equal(sent.length, 1);
  assert.equal(sent[0].msg, "unclear");
  assert.deepEqual(sent[0].data.context.rows, ["-1d4 Penalty"]);
  assert.equal(sent[0].data.comment, "why minus?");
  assert.equal(sent[0].data.context.messageId, "m1");
});

test("closing the report dialog sends nothing", async () => {
  installDom();
  const before = reports().length;
  env.dialogAnswer = () => null;
  await press(reportBar({ message: { id: "m2" }, panel: panel() }, ), "error");
  assert.equal(reports().length, before);
});

test("report text from a panel is escaped in the dialog", async () => {
  installDom();
  let content = "";
  env.dialogAnswer = dialog => { content = dialog.content; return null; };
  const p = document.createElement("div");
  const r = document.createElement("div"); r.className = "rl-row";
  const b = document.createElement("span"); b.className = "rl-label"; b.textContent = "<img src=x onerror=alert(1)>";
  r.append(b); p.append(r);
  await press(reportBar({ message: { id: "m3" }, panel: p }), "error");
  assert.doesNotMatch(content, /<img/);
  assert.match(content, /&lt;img/);
});

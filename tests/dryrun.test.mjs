// RL-5: usedtp Logger's dry run loads a branch copy next to the installed one. Only one copy may act at a time,
// the branch must not take over the installed copy's settings, and cleanup must give the installed copy back.
import { test } from "node:test";
import assert from "node:assert/strict";
import { setup } from "./helpers/env.mjs";

const env = setup();

test("only the copy that acts runs its hooks", async () => {
  // Two separate module instances stand for the installed copy and a branch copy.
  const installed = await import("../scripts/copy.mjs?installed");
  const branch = await import("../scripts/copy.mjs?branch");
  const ran = [];
  installed.onHook("x.test", () => ran.push("installed"));
  const stop = branch.startDryRun();
  branch.onHook("x.test", () => ran.push("branch"));
  Hooks.callAll("x.test");
  assert.deepEqual(ran, ["branch"]);
  assert.throws(() => installed.startDryRun(), /another Roll Lessons dry run/);
  stop();
  ran.length = 0;
  Hooks.callAll("x.test");
  assert.deepEqual(ran, ["installed"]);
  assert.equal(branch.ownListeners.get("x.test").size, 1);
});

test("dryRunSetup keeps installed settings, swaps the API and gives it back", async () => {
  const { registerSettings } = await import("../scripts/settings.mjs");
  registerSettings(() => {});
  const registered = [];
  game.settings.settings = new Map([...env.store.keys()].map(k => [k, {}]));
  const real = game.settings.register;
  game.settings.register = (m, k, o) => { registered.push(`${m}.${k}`); return real(m, k, o); };
  const installedApi = { installed: true };
  game.modules.get("roll-lessons").api = installedApi;
  const { dryRunSetup } = await import("../scripts/selftest.mjs");
  const run = await dryRunSetup();
  assert.deepEqual(registered, [], "no installed setting registered again");
  assert.equal(typeof run.suite, "function");
  assert.equal(run.title, "Roll Lessons");
  assert.equal(typeof game.modules.get("roll-lessons").api.review, "function");
  assert.ok(globalThis.rollLessonsDryRun, "branch copy acts");
  const { RuleBook } = await import("../scripts/rules.mjs");
  assert.equal(RuleBook.status.state, "ok");
  run.cleanup();
  assert.equal(game.modules.get("roll-lessons").api, installedApi);
  assert.equal(globalThis.rollLessonsDryRun, undefined);
  game.settings.register = real;
});


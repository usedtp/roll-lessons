// main.mjs loads, registers its settings, hooks and API, and registers the self-test with usedtp Logger.
import { test } from "node:test";
import assert from "node:assert/strict";
import { setup } from "./helpers/env.mjs";

const env = setup();
const registered = [];
game.modules.get("usedtp-logger").api.selfTest = { register: (id, suite, opts) => registered.push({ id, suite, opts }) };
await import("../scripts/main.mjs");

const hookNames = () => [...env.hooks.values()].map(h => h.name);

test("init registers settings, hooks and the API", () => {
  Hooks.callAll("init");
  for (const key of ["enabled", "visibility", "detail", "expanded", "customRules", "rollLog", "hideZeroDamage", "reportButtons", "trueStrikeNote"]) {
    assert.ok(env.store.has(`roll-lessons.${key}`), `setting ${key}`);
  }
  for (const name of ["dnd5e.postBuildRollConfig", "dnd5e.postRollConfiguration", "dnd5e.preConfigureInitiative", "dnd5e.renderChatMessage", "createChatMessage"]) {
    assert.ok(hookNames().includes(name), `hook ${name}`);
  }
  const api = game.modules.get("roll-lessons").api;
  assert.equal(typeof api.review, "function");
  assert.equal(typeof api.readAllLogs, "function");
});

test("setup loads the rules and ready registers the self-test", async () => {
  const { RuleBook } = await import("../scripts/rules.mjs");
  Hooks.callAll("setup");
  assert.equal(await RuleBook.ready, true);
  Hooks.callAll("ready");
  assert.equal(registered.length, 1);
  assert.equal(registered[0].id, "roll-lessons");
  assert.equal(typeof registered[0].suite, "function");
});

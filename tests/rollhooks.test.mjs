// The three dnd5e roll hooks, reached as dnd5e fires them: each roll gets the stamp the panel is built from.
import { test } from "node:test";
import assert from "node:assert/strict";
import { setup } from "./helpers/env.mjs";

const env = setup();
CONFIG.DND5E = { abilities: { str: { label: "Strength" }, dex: { label: "Dexterity" } }, skills: { ath: { label: "Athletics" } } };
const { cfg } = await import("../scripts/settings.mjs");
const { registerAll } = await import("../scripts/wire.mjs");
const { RuleBook } = await import("../scripts/rules.mjs");
await RuleBook.load();
registerAll();

const hero = () => env.actor({ name: "Test Fighter", owners: ["p1"], system: { abilities: { str: { mod: 3 }, dex: { mod: 1 } }, attributes: { prof: 2 }, skills: { ath: { prof: { multiplier: 1 } } } } });
const keys = L => L.i.map(i => i[0]);
const errors = () => env.logged.filter(l => l.level === "error");

test("a skill roll is stamped with its parts when its config is built", () => {
  const process = { subject: hero(), ability: "str", skill: "ath", hookNames: ["skill"] };
  const rc = { parts: ["@mod", "@prof"], data: { mod: 3, prof: 2 } };
  Hooks.callAll("dnd5e.postBuildRollConfig", process, rc, 0);
  const L = rc.options.rollLessons;
  assert.equal(L.v, 2);
  assert.equal(L.k, "skill");
  assert.deepEqual(keys(L), ["mod", "prof.proficient"]);
});

test("with Roll Lessons turned off no roll is stamped", t => {
  cfg.enabled = false;
  t.after(() => { cfg.enabled = true; });
  const rc = { parts: ["@mod"], data: { mod: 3 } };
  Hooks.callAll("dnd5e.postBuildRollConfig", { subject: hero(), hookNames: ["skill"] }, rc, 0);
  Hooks.callAll("dnd5e.preConfigureInitiative", hero(), rc);
  assert.equal(rc.options, undefined);
});

test("a config rebuilt with numbers keeps the sources of its first build", () => {
  const process = { subject: hero(), ability: "str", hookNames: ["damage"] };
  const data = { mod: 3 };
  Hooks.callAll("dnd5e.postBuildRollConfig", process, { parts: ["1d8", "@mod"], data }, 0);
  const rebuilt = { parts: ["1d8", "3"], data };
  Hooks.callAll("dnd5e.postBuildRollConfig", process, rebuilt, 0);
  assert.deepEqual(keys(rebuilt.options.rollLessons), ["dmgBase", "mod.damage"]);
});

test("parts another module split inside brackets are joined again", () => {
  const rc = { parts: ["(floor((@details.level", "1) / 6))d6"], data: { details: { level: 1 } }, options: { type: "radiant" } };
  Hooks.callAll("dnd5e.postBuildRollConfig", { subject: {}, hookNames: ["damage"] }, rc, 0);
  assert.deepEqual(rc.options.rollLessons.pp, ["(floor((@details.level + 1) / 6))d6"]);
});

test("a roll whose build hook was missed is stamped from its roll class", () => {
  class DamageRoll { constructor() { this.options = {}; } }
  const roll = new DamageRoll();
  Hooks.callAll("dnd5e.postRollConfiguration", [roll], { subject: hero(), rolls: [{ parts: ["1d8", "@mod"], data: { mod: 3 } }] });
  assert.equal(roll.options.rollLessons.v, 2);
  assert.equal(roll.options.rollLessons.k, "damage");
});

test("a stamped roll keeps its stamp when advantage is decided", () => {
  const stamp = { v: 2, k: "attack", i: [["mod.attack", 3]], c: {} };
  const roll = { options: { rollLessons: stamp, advantageMode: 0 } };
  Hooks.callAll("dnd5e.postRollConfiguration", [roll], { subject: hero(), rolls: [{ parts: ["@mod"], data: { mod: 3 } }] });
  assert.equal(roll.options.rollLessons, stamp);
  assert.equal(stamp.r, undefined, "a normal roll gets no Advantage or Disadvantage reasons");
});

test("initiative from the combat tracker is stamped as initiative", () => {
  const rollConfig = { parts: ["@mod"], data: { mod: 1 } };
  Hooks.callAll("dnd5e.preConfigureInitiative", hero(), rollConfig);
  assert.equal(rollConfig.options.rollLessons.k, "initiative");
});

test("a broken roll config logs one error and the roll goes on", () => {
  const before = errors().length;
  const rc = { parts: 5 };
  assert.doesNotThrow(() => Hooks.callAll("dnd5e.postBuildRollConfig", { subject: hero(), hookNames: ["skill"] }, rc, 0));
  assert.equal(errors().length, before + 1);
  assert.match(errors().at(-1).msg, /postBuildRollConfig failed/);
  const roll = { options: null };
  Hooks.callAll("dnd5e.postRollConfiguration", [roll], { subject: hero() });
  assert.match(errors().at(-1).msg, /postRollConfiguration failed/);
});

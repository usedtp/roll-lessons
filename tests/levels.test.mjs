// Rules that change with level, checked at character levels 1, 5, 11 and 20 (2024 PHB). The modules were first
// used with a level 3 party only, so every value here must come from the character's real level.
import { test } from "node:test";
import assert from "node:assert/strict";
import { setup } from "./helpers/env.mjs";
import { installDom, lines } from "./helpers/dom.mjs";

setup();
installDom();
const { RuleBook } = await import("../scripts/rules.mjs");
const { buildBody } = await import("../scripts/render.mjs");
const { buildLessons, rageDamage, spellScalingOf } = await import("../scripts/breakdown.mjs");
const { trueStrikeDice } = await import("../scripts/truestrike.mjs");
await RuleBook.load();

const LEVELS = [1, 5, 11, 20];
// 2024 PHB: Proficiency Bonus by level, Cantrip Upgrade steps (5, 11, 17), Rage Damage by Barbarian level.
const PROF = { 1: 2, 5: 3, 11: 4, 20: 6 };
const CANTRIP_STEPS = level => Math.floor((level + 1) / 6);

/** A damage part as dnd5e 6.0.6's DamageField: "whole" scaling adds one die per step. */
const part = (number, faces, scales = true) => ({
  scaledFormula: n => `${number + (scales ? n : 0)}d${faces}`
});
const spell = (level, subject) => ({ type: "spell", system: { level }, actor: null, ...subject });
/** A damage roll config from a spell's activity, scaled as dnd5e scales it. */
function spellDamage({ spellLevel, steps, dmgPart, charLevel }) {
  const item = spell(spellLevel);
  const actor = { system: { details: { level: charLevel }, attributes: { prof: PROF[charLevel] } } };
  const subject = { item, actor, damage: { parts: [dmgPart] }, getActionType: () => "rsak" };
  const rc = { parts: [dmgPart.scaledFormula(steps)], data: { scaling: { increase: steps } }, options: { type: "fire" } };
  return { L: buildLessons({ subject }, rc, "damage"), rc, item, subject };
}
const panelText = (L, dice) => lines(buildBody({ total: 10, dice, terms: dice, options: {} }, L, { system: {} })).join("\n");

test("Rage Damage at Barbarian levels 1, 5, 11 and 20 is +2, +2, +3, +4, with the 8/9 and 15/16 edges", () => {
  const at = levels => rageDamage({ system: {}, classes: { barbarian: { system: { levels } } } });
  assert.deepEqual(LEVELS.map(at), [2, 2, 3, 4]);
  assert.deepEqual([8, 9, 15, 16].map(at), [2, 3, 3, 4]);
});

test("True Strike's extra Radiant dice: none at level 1, then 1, 2 and 3 at levels 5, 11 and 20", () => {
  assert.deepEqual(LEVELS.map(trueStrikeDice), [0, 1, 2, 3]);
  assert.deepEqual([4, 10, 16, 17].map(trueStrikeDice), [0, 1, 2, 3]);
});

test("a cantrip's scaled dice say Cantrip Upgrade with the spell's own dice, from level 5 on", () => {
  for (const level of LEVELS) {
    const steps = CANTRIP_STEPS(level);
    const { L } = spellDamage({ spellLevel: 0, steps, dmgPart: part(1, 10), charLevel: level });
    const key = L.i[0][0];
    if (level === 1) { assert.equal(key, "dmgBase", "level 1 rolls the listed 1d10"); continue; }
    assert.equal(key, "cantripUpgrade", `level ${level}`);
    assert.deepEqual(L.c.sc, { b: "1d10", n: steps, z: 0 });
    assert.equal(L.c.l, level);
    const text = panelText(L, [{ number: 1 + steps, faces: 10, total: 10, results: [{ result: 10, active: true }] }]);
    assert.match(text, new RegExp(`The spell lists 1d10\\. At level ${level} the dice shown here are rolled`), text);
  }
});

test("a spell cast with a higher slot names the slot and the spell's own dice; its own slot stays as listed", () => {
  const own = spellDamage({ spellLevel: 1, steps: 0, dmgPart: part(2, 8), charLevel: 5 });
  assert.equal(own.L.i[0][0], "dmgBase");
  for (const [slot, steps] of [[3, 2], [9, 8]]) {
    const { L } = spellDamage({ spellLevel: 1, steps, dmgPart: part(2, 8), charLevel: 20 });
    assert.equal(L.i[0][0], "spellUpcast");
    assert.deepEqual(L.c.sc, { b: "2d8", n: steps, s: slot, z: 1 });
    const text = panelText(L, [{ number: 2 + steps, faces: 8, total: 10, results: [{ result: 10, active: true }] }]);
    assert.match(text, new RegExp(`level ${slot} spell slot, above its own level 1\\. The spell lists 2d8`), text);
  }
});

test("a damage part that does not scale is never relabelled", () => {
  const { L } = spellDamage({ spellLevel: 1, steps: 2, dmgPart: part(2, 8, false), charLevel: 11 });
  assert.equal(L.i[0][0], "dmgBase");
  assert.equal(L.c.sc, undefined);
  assert.equal(spellScalingOf({}, { parts: ["2d8"] }, { type: "weapon" }), null, "only spells");
});

test("dice written with a class level are not called the cantrip rule", () => {
  const L = buildLessons({ subject: {} }, { parts: ["(@classes.monk.levels)d4"], data: { classes: { monk: { levels: 11 } } }, options: { type: "bludgeoning" } }, "damage");
  assert.equal(L.i[0][0], "classLevelDice");
  const cantrip = buildLessons({ subject: {} }, { parts: ["(floor((@details.level + 1) / 6))d6"], data: { details: { level: 11 } }, options: { type: "radiant" } }, "damage");
  assert.equal(cantrip.i[0][0], "cantripUpgrade");
});

test("the Proficiency Bonus row reads the real level and bonus at levels 1, 5, 11 and 20", () => {
  for (const level of LEVELS) {
    const actor = { documentName: "Actor", system: { details: { level }, attributes: { prof: PROF[level] }, abilities: { dex: { value: 14, mod: 2, save: { prof: { multiplier: 1 } } } } } };
    const L = buildLessons({ subject: actor, ability: "dex" }, { parts: ["@mod", "@prof"], data: { mod: 2, prof: PROF[level] }, options: { target: 15 } }, "save");
    assert.equal(L.c.l, level);
    assert.equal(L.c.p, PROF[level]);
    const text = panelText(L, []);
    assert.match(text, new RegExp(`At level ${level} the bonus is ${PROF[level]}\\b`), text);
  }
});

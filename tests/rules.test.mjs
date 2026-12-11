// RL-4, RL-9, RL-10, RL-11: rule text checked against dnd5e 6.0.6's 2024 SRD content.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { setup } from "./helpers/env.mjs";
import { installDom, lines } from "./helpers/dom.mjs";

const env = setup();
installDom();
const { RuleBook } = await import("../scripts/rules.mjs");
const { buildBody } = await import("../scripts/render.mjs");
const { rageDamage } = await import("../scripts/breakdown.mjs");
await RuleBook.load();
const lang = JSON.parse(fs.readFileSync(new URL("../lang/en.json", import.meta.url), "utf8")).ROLLLESSONS;

test("Rage Damage comes from the scale value, else Barbarian level, else unknown", () => {
  assert.equal(rageDamage({ system: { scale: { barbarian: { "rage-damage": { value: 3 } } } } }), 3);
  assert.equal(rageDamage({ system: {}, classes: { barbarian: { system: { levels: 1 } } } }), 2);
  assert.equal(rageDamage({ system: {}, classes: { barbarian: { system: { levels: 9 } } } }), 3);
  assert.equal(rageDamage({ system: {}, classes: { barbarian: { system: { levels: 16 } } } }), 4);
  assert.equal(rageDamage({ system: {} }), null);
});

test("unknown Rage Damage says so instead of +1", () => {
  game.i18n.localize = k => lang[k.split(".")[1]]?.[k.split(".")[2]] ?? k;
  game.i18n.format = (k, d) => (lang[k.split(".")[1]]?.[k.split(".")[2]] ?? k).replace(/\{(\w+)\}/g, (_, n) => d[n]);
  const out = lines(buildBody({ total: 8, dice: [], options: {} }, { v: 2, k: "damage", i: [], c: { rg: null } }, { system: {} })).join("\n");
  assert.match(out, /Add your Rage Damage \(\+2 at Barbarian levels 1-8, \+3 at 9-15, \+4 at 16\+\) by hand/);
  assert.doesNotMatch(out, /\+1/);
  const known = lines(buildBody({ total: 8, dice: [], options: {} }, { v: 2, k: "damage", i: [], c: { rg: 3 } }, { system: {} })).join("\n");
  assert.match(known, /Add \+3 by hand/);
});

test("a Critical Hit on 19 names the 19, not a natural 20", () => {
  game.user = game.users.get("gm");
  const foe = env.actor({ name: "Ogre", system: { attributes: { ac: { value: 25 } } } });
  const roll = { total: 24, isCritical: true, dice: [{ total: 19, faces: 20, results: [{ result: 19, active: true }] }], options: {} };
  const out = lines(buildBody(roll, { v: 2, k: "attack", i: [], c: {} }, { system: { targets: [{ name: "Ogre", actor: foe.uuid, ac: 25 }] } })).join("\n");
  assert.match(out, /Ogre: Critical Hit \(natural 19, inside this attack's critical range\)/);
  assert.doesNotMatch(out, /natural 20/);
});

test("Magic Missile and True Strike texts carry no rule the 2024 SRD lacks", () => {
  const mm = RuleBook.data["item.magic-missile"].text;
  assert.doesNotMatch(mm, /saving throw/);
  assert.match(mm, /1d4 \+ 1 Force/);
  assert.doesNotMatch(lang.trueStrike.fixB, /start of your next turn/);
});

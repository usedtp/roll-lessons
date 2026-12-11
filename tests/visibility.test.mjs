// RL-2: players see AC, DCs and defenses only as dnd5e's visibility settings allow, or on creatures they can observe.
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { setup } from "./helpers/env.mjs";
import { installDom, lines } from "./helpers/dom.mjs";

let env = setup();
installDom();
const { RuleBook } = await import("../scripts/rules.mjs");
const { buildBody } = await import("../scripts/render.mjs");
const { cfg } = await import("../scripts/settings.mjs");
await RuleBook.load();

let foe, hero, wizard;
const fmt = (k, d) => `${k.replace("ROLLLESSONS.", "")}${d ? ` ${JSON.stringify(d)}` : ""}`;

beforeEach(() => {
  env = setup({ me: "p1", settings: { "dnd5e.attackRollVisibility": "all", "dnd5e.challengeVisibility": "all" } });
  installDom();
  game.i18n.format = fmt;
  game.i18n.localize = k => k.replace("ROLLLESSONS.", "");
  CONFIG.DND5E = { abilities: { wis: { label: "Wisdom" }, int: { label: "Intelligence" } }, damageTypes: { fire: { label: "Fire" } } };
  cfg.detail = "advanced";
  foe = env.actor({ name: "Ogre", system: { attributes: { ac: { value: 15 } }, traits: { dr: { value: ["fire"] }, di: { value: [] }, dv: { value: [] } } } });
  hero = env.actor({ name: "Hero", owners: ["p1"], system: { attributes: { ac: { value: 18 } } } });
  wizard = env.actor({ name: "Mage", system: { abilities: { int: { mod: 4 } }, attributes: { prof: 3, spellcasting: "int" } } });
});

const attack = (total, d20 = 12) => ({ total, dice: [{ total: d20, faces: 20, results: [{ result: d20, active: true }] }], options: {} });
const L = k => ({ v: 2, k, i: [], c: {} });
const msg = (o = {}) => ({ id: "m1", author: game.users.get(o.author ?? "p1"), speaker: { alias: "Hero" }, system: { targets: o.targets ?? [], activity: o.activity }, ...o.extra });
const tgt = a => ({ name: a.name, actor: a.uuid, ac: 99 });
const text = (roll, l, m) => lines(buildBody(roll, l, m)).join("\n");

test("attack: 'all' shows the AC", () => {
  assert.match(text(attack(16), L("attack"), msg({ targets: [tgt(foe)] })), /attackHit \{"name":"Ogre","total":16,"ac":15\}/);
});

test("attack: 'hideAC' shows hit or miss without the AC", () => {
  env.store.set("dnd5e.attackRollVisibility", "hideAC");
  const out = text(attack(16), L("attack"), msg({ targets: [tgt(foe)] }));
  assert.match(out, /attackHitNoAC \{"name":"Ogre"\}/);
  assert.doesNotMatch(out, /15/);
});

test("attack: 'none' shows no outcome for the foe, but the player's own creature keeps its AC", () => {
  env.store.set("dnd5e.attackRollVisibility", "none");
  const out = text(attack(19), L("attack"), msg({ targets: [tgt(foe), tgt(hero)] }));
  assert.doesNotMatch(out, /Ogre/);
  assert.match(out, /attackHit \{"name":"Hero","total":19,"ac":18\}/);
});

test("attack: the GM always sees the AC", () => {
  env.store.set("dnd5e.attackRollVisibility", "none");
  env.setUser("gm");
  assert.match(text(attack(16), L("attack"), msg({ targets: [tgt(foe)] })), /"ac":15/);
});

test("damage: a player sees no resistance on a creature they cannot observe; the GM does", () => {
  const dmg = { total: 10, dice: [], options: { type: "fire" } };
  assert.doesNotMatch(text(dmg, L("damage"), msg({ targets: [tgt(foe)] })), /resist/);
  env.setUser("gm");
  assert.match(text(dmg, L("damage"), msg({ targets: [tgt(foe)] })), /resist/);
});

function saveSetup() {
  const spell = env.item(wizard, { name: "Hold Person", type: "spell", system: { ability: "int" } });
  const activity = { uuid: `${spell.uuid}.Activity.a1`, actor: wizard, item: spell, save: { ability: { first: () => "wis" }, dc: { calculation: "spellcasting" } } };
  env.uuids.set(activity.uuid, activity);
  return { activity: { uuid: activity.uuid } };
}
const save = total => ({ total, dice: [{ total: 9, faces: 20, results: [{ result: 9, active: true }] }], options: { target: 15 } });

test("save: challenge hidden shows no DC and no outcome", () => {
  env.store.set("dnd5e.challengeVisibility", "none");
  const out = text(save(12), L("save"), msg({ author: "gm", extra: { shouldDisplayChallenge: false }, ...saveSetup() }));
  assert.doesNotMatch(out, /15|saveFailed|saveSucceeded|dcBuilt|dcSet|target/);
  assert.match(out, /saveWhyAbility/);
});

test("save: DC shown, but not the caster's modifiers on a creature the player cannot observe", () => {
  const out = text(save(12), L("save"), msg({ extra: { shouldDisplayChallenge: true }, ...saveSetup() }));
  assert.match(out, /dcSet \{"dc":15,"item":"Hold Person"\}/);
  assert.doesNotMatch(out, /dcBuilt/);
  env.setUser("gm");
  assert.match(text(save(12), L("save"), msg(saveSetup())), /dcBuilt/);
});

test("save: without shouldDisplayChallenge, 'player' hides a GM's DC from a player", () => {
  env.store.set("dnd5e.challengeVisibility", "player");
  const out = text(save(12), L("check"), msg({ author: "gm" }));
  assert.doesNotMatch(out, /15/);
  assert.match(text(save(12), L("check"), msg({ author: "p2" })), /15/);
});

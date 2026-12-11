// RL-1: the GM's client acts on roll data only after checking it against the documents.
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { setup } from "./helpers/env.mjs";

let env = setup();
let todos;
const { markUsed } = await import("../scripts/effects.mjs");
const { watchOff } = await import("../scripts/offeffects.mjs");
const { cfg } = await import("../scripts/settings.mjs");
const writer = () => true;

beforeEach(() => {
  env = setup();
  cfg.enabled = true;
  todos = [];
  const get = game.modules.get;
  game.modules.get = id => (id === "table-check" ? { active: true, api: { todo: { add: t => todos.push(t) } } } : get(id));
  game.i18n.format = (k, d) => `${k} ${JSON.stringify(d)}`;
});

const once = "Add 1d4 to your next attack roll.";
const lessons = list => [{ options: { rollLessons: { v: 2, i: [["x", 1, null, "e", list]] } } }];
const offRolls = list => [{ options: { rollLessons: { v: 2, off: list } } }];

function world() {
  const hero = env.actor({ name: "Hero", owners: ["p1"] });
  const foe = env.actor({ name: "Foe" });
  const ally = env.actor({ name: "Ally", owners: ["p2"] });
  return { hero, foe, ally };
}

test("markUsed flags a one-roll effect on the speaker the author owns", async () => {
  const { hero } = world();
  const e = env.effect(hero, { name: "Guidance", description: once });
  const m = env.message({ author: "p1", actor: hero, rolls: lessons([{ n: "Guidance", u: e.uuid, x1: 1 }]) });
  await markUsed(m, writer);
  assert.equal(e.flags["roll-lessons"]?.usedBy, m.id);
});

test("markUsed ignores an effect on another actor", async () => {
  const { hero, foe } = world();
  const e = env.effect(foe, { name: "Curse", description: once });
  const m = env.message({ author: "p1", actor: hero, rolls: lessons([{ n: "Guidance", u: e.uuid, x1: 1 }]) });
  await markUsed(m, writer);
  assert.equal(e.flags["roll-lessons"]?.usedBy, undefined);
  assert.equal(env.updates.length, 0);
});

test("markUsed ignores a speaker the author does not own", async () => {
  const { ally } = world();
  const e = env.effect(ally, { name: "Bless", description: once });
  const m = env.message({ author: "p1", actor: ally, rolls: lessons([{ n: "Bless", u: e.uuid, x1: 1 }]) });
  await markUsed(m, writer);
  assert.equal(env.updates.length, 0);
});

test("markUsed ignores x1 when the effect's own text does not say next roll", async () => {
  const { hero } = world();
  const e = env.effect(hero, { name: "Rage", description: "Bonus to damage while raging." });
  const m = env.message({ author: "p1", actor: hero, rolls: lessons([{ n: "Rage", u: e.uuid, x1: 1 }]) });
  await markUsed(m, writer);
  assert.equal(env.updates.length, 0);
});

test("markUsed accepts an effect on an item the speaker carries", async () => {
  const { hero } = world();
  const sword = env.item(hero, { name: "Sword" });
  const e = env.effect(sword, { name: "Charge", description: once });
  const m = env.message({ author: "p1", actor: hero, rolls: lessons([{ u: e.uuid, x1: 1 }]) });
  await markUsed(m, writer);
  assert.equal(e.flags["roll-lessons"]?.usedBy, m.id);
});

test("watchOff labels the to-do with the effect's own name", () => {
  const { hero } = world();
  const e = env.effect(hero, { name: "Rage", disabled: true });
  const m = env.message({ author: "p1", actor: hero, rolls: offRolls([{ n: "Bless", why: "off", u: e.uuid }]) });
  watchOff(m);
  assert.equal(todos.length, 1);
  assert.equal(todos[0].id, `rl-off-${e.uuid}`);
  assert.deepEqual(todos[0].actions.map(a => a.label), ['ROLLLESSONS.todo.turnOn {"name":"Rage"}']);
  assert.equal(todos[0].lines[0], 'ROLLLESSONS.todo.offEffect {"name":"Rage","who":"Hero"}');
  assert.deepEqual(todos[0].actors, [hero.uuid]);
});

test("watchOff skips an effect on another actor, an effect that is on, and an unowned speaker", () => {
  const { hero, foe, ally } = world();
  const curse = env.effect(foe, { name: "Curse", disabled: true });
  const on = env.effect(hero, { name: "Bless", disabled: false });
  const allyOff = env.effect(ally, { name: "Rage", disabled: true });
  watchOff(env.message({ author: "p1", actor: hero, rolls: offRolls([{ n: "Bless", why: "off", u: curse.uuid }, { n: "Bless", why: "off", u: on.uuid }]) }));
  watchOff(env.message({ author: "p1", actor: ally, rolls: offRolls([{ n: "Rage", why: "off", u: allyOff.uuid }]) }));
  assert.equal(todos.length, 0);
});

test("watchOff's button turns on the checked effect", async () => {
  const { hero } = world();
  const e = env.effect(hero, { name: "Rage", disabled: true });
  watchOff(env.message({ author: "p1", actor: hero, rolls: offRolls([{ why: "off", u: e.uuid }]) }));
  assert.equal(todos[0].check(), true);
  await todos[0].actions[0].run();
  assert.equal(e.disabled, false);
  assert.equal(todos[0].check(), false);
});

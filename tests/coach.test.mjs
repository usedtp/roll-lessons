// Coaching (2024 PHB, Playing the Game, Bonus Actions; Rules Glossary, Heroic Inspiration): one tip per turn to
// the player after their Action, and the GM's missed-options summary when a combat ends.
import { test } from "node:test";
import assert from "node:assert/strict";
import { setup } from "./helpers/env.mjs";

const env = setup({ me: "p1" });
env.useLang();
const { cfg } = await import("../scripts/settings.mjs");
const rules = await import("../scripts/coach-rules.mjs");
const coach = await import("../scripts/coach.mjs");

const slots = (o = {}) => ({ levels: { 1: 0, 2: 0, 3: 0, ...o.levels }, pact: { level: 0, value: 0, ...o.pact } });
const feature = (name, o = {}) => ({ name, activities: [{ activation: "bonus" }], ...o });
const spell = (name, level, o = {}) => ({ name, spell: { level, method: "spell", prepared: 1, ...o }, activities: [{ activation: "bonus" }] });

/** A character owned by p1 with a Bonus Action feature and a weapon with an Action attack. */
function hero({ heroic = false, uses } = {}) {
  const actor = env.actor({ name: "Test Hero", type: "character", owners: ["p1"], system: { attributes: { inspiration: heroic } } });
  const second = env.item(actor, { name: "Second Wind", type: "feat", system: uses ? { uses } : {} });
  const sword = env.item(actor, { name: "Longsword", type: "weapon" });
  const bonus = env.activity(second, { type: "heal", activation: { type: "bonus" } });
  const attack = env.activity(sword, { type: "attack", activation: { type: "action" } });
  env.uuids.set(bonus.uuid, bonus);
  env.uuids.set(attack.uuid, attack);
  return { actor, bonus, attack };
}
let n = 0;
const combatFor = actor => ({ id: `c${++n}`, round: 1, combatant: { id: `cb${n}`, name: actor.name, actor, defeated: false } });
const card = (activity, author = "p1") => env.message({ author, type: "usage", system: { activity: { uuid: activity.uuid } } });
const summaries = () => [...game.messages.values()].filter(m => /rl-coach/.test(m.content ?? ""));
const tips = () => env.notes.filter(x => x.type === "info").map(x => x.message);
const fresh = () => { env.notes.length = 0; Object.assign(cfg, { enabled: true, coachTips: true, coachSummary: true, detail: "beginner" }); env.as("p1"); };

test("rules: a feature with a Bonus Action activation is an option; one with no uses left is not", () => {
  assert.deepEqual(rules.bonusOptions([feature("Second Wind"), feature("Rage", { uses: { max: 2, value: 0 } })], slots()), ["Second Wind"]);
  assert.deepEqual(rules.bonusOptions([feature("Step", { activities: [{ activation: "bonus", uses: { max: 1, value: 0 } }] })], slots()), []);
  assert.deepEqual(rules.bonusOptions([{ name: "Longsword", activities: [{ activation: "action" }] }], slots()), []);
});

test("rules: a leveled spell needs a slot of its level or higher, a cantrip needs none", () => {
  assert.deepEqual(rules.bonusOptions([spell("Healing Word", 1)], slots()), []);
  assert.deepEqual(rules.bonusOptions([spell("Healing Word", 1)], slots({ levels: { 3: 1 } })), ["Healing Word"]);
  assert.deepEqual(rules.bonusOptions([spell("Misty Step", 2)], slots({ levels: { 1: 2 } })), []);
  assert.deepEqual(rules.bonusOptions([spell("Shillelagh", 0)], slots()), ["Shillelagh"]);
  assert.deepEqual(rules.bonusOptions([spell("Hex", 1, { method: "pact" })], slots({ pact: { level: 1, value: 1 } })), ["Hex"]);
});

test("rules: an unprepared spell or a ritual-only spell is not an option; at will and innate need no slot", () => {
  assert.deepEqual(rules.bonusOptions([spell("Healing Word", 1, { prepared: 0 })], slots({ levels: { 1: 1 } })), []);
  assert.deepEqual(rules.bonusOptions([spell("Healing Word", 1, { method: "ritual" })], slots({ levels: { 1: 1 } })), []);
  assert.deepEqual(rules.bonusOptions([spell("Misty Step", 2, { method: "innate" })], slots()), ["Misty Step"]);
});

test("rules: the tip comes after the Action, once, Bonus Action first, then Heroic Inspiration", () => {
  const o = { options: ["Second Wind"], heroic: true };
  assert.equal(rules.tipFor({ action: false }, o), null, "no Action yet");
  assert.deepEqual(rules.tipFor({ action: true }, o), { kind: "bonus", names: ["Second Wind"] });
  assert.deepEqual(rules.tipFor({ action: true, bonus: true }, o), { kind: "heroic" });
  assert.equal(rules.tipFor({ action: true, tipped: true }, o), null, "one per turn");
  assert.equal(rules.tipFor({ action: true, bonus: true }, { options: ["Second Wind"] }), null);
  assert.equal(rules.tipFor({ action: true }, { options: "abcd".split("") }).names.length, rules.MAX_NAMES);
});

test("rules: the summary counts turns with an unused Bonus Action and Heroic Inspiration held on every turn", () => {
  const rows = rules.summarize([
    { combatantId: "a", name: "Test Hero", options: ["Second Wind"], bonus: false, heroic: true },
    { combatantId: "a", name: "Test Hero", options: ["Second Wind"], bonus: true, heroic: true },
    { combatantId: "b", name: "Test Goblin", options: [], bonus: false },
    { combatantId: "c", name: "Test Ally", options: ["Rage"], bonus: true, heroic: true },
    { combatantId: "c", name: "Test Ally", options: ["Rage"], bonus: true, heroic: false }
  ]);
  assert.deepEqual(rows, [{ name: "Test Hero", turns: 2, missed: 1, options: ["Second Wind"], heroicHeld: true }]);
});

test("player: after the Action on their turn, one tip names the Bonus Action option", () => {
  fresh();
  const { actor, attack } = hero();
  const combat = combatFor(actor);
  coach.onCombatUpdate(combat, { round: 1, turn: 0 });
  coach.onUsage(card(attack));
  assert.deepEqual(tips(), ["Tip: you still have your Bonus Action this turn (Second Wind). 2024 rules: you can take one Bonus Action on your turn when a feature, spell or item says you can."]);
  coach.onUsage(card(attack));
  assert.equal(tips().length, 1, "at most one tip per turn");
  coach.onCombatUpdate(combat, { turn: 1 });
  coach.onCombatUpdate(combat, { round: 2, turn: 0 });
  coach.onUsage(card(attack));
  assert.equal(tips().length, 2, "a new turn can tip again");
  coach.forget(combat.id);
});

test("player: Bonus Action already used, Heroic Inspiration held: the tip is about Heroic Inspiration", () => {
  fresh();
  const { actor, attack, bonus } = hero({ heroic: true });
  const combat = combatFor(actor);
  coach.onCombatUpdate(combat, { round: 1 });
  coach.onUsage(card(bonus));
  coach.onUsage(card(attack));
  assert.match(tips()[0], /^Tip: you have Heroic Inspiration/);
  coach.forget(combat.id);
});

test("player: no tip with tips off, outside combat, on another player's card, for the GM, or when the module is off", () => {
  const { actor, attack } = hero();
  fresh();
  coach.onUsage(card(attack));
  assert.equal(tips().length, 0, "not in combat");
  const combat = combatFor(actor);
  for (const [why, change] of [["tips off", () => { cfg.coachTips = false; }], ["module off", () => { cfg.enabled = false; }], ["GM", () => env.as("gm")]]) {
    fresh();
    coach.onCombatUpdate(combat, { round: 1 });
    change();
    coach.onUsage(card(attack));
    assert.equal(tips().length, 0, why);
  }
  fresh();
  coach.onCombatUpdate(combat, { round: 2 });
  coach.onUsage(card(attack, "p2"));
  assert.equal(tips().length, 0, "card made by another user");
  coach.forget(combat.id);
});

test("player: a defeated combatant or a combat not started gets no turn record", () => {
  fresh();
  const { actor } = hero();
  coach.onCombatUpdate({ ...combatFor(actor), round: 0 }, { round: 0 });
  const dead = combatFor(actor);
  dead.combatant.defeated = true;
  coach.onCombatUpdate(dead, { round: 1 });
  assert.equal(coach.turnFor(actor), null);
});

test("an Incapacitated creature has no Bonus Action options", () => {
  const { actor } = hero();
  assert.deepEqual(coach.optionsOf(actor), ["Second Wind"]);
  env.effect(actor, { name: "Stunned", statuses: ["stunned", "incapacitated"] });
  assert.deepEqual(coach.optionsOf(actor), []);
});

test("GM: when the combat ends, one GM whispers the summary to the GMs; nothing when nothing was missed", async () => {
  fresh();
  env.as("gm");
  const { actor, bonus } = hero();
  const combat = combatFor(actor);
  coach.onCombatUpdate(combat, { round: 1 });
  coach.onCombatUpdate(combat, { round: 2 });
  coach.onUsage(card(bonus, "p1"));
  const before = summaries().length;
  await coach.onCombatEnd(combat);
  const msg = summaries().at(-1);
  assert.equal(summaries().length, before + 1);
  assert.deepEqual(msg.whisper, ["gm"]);
  assert.match(msg.content, /<strong>Test Hero<\/strong>: Bonus Action unused on 1 of 2 turns \(Second Wind\)\./);
  assert.equal(coach.rowsFor(combat.id).length, 0, "record dropped");

  const clean = combatFor(actor);
  coach.onCombatUpdate(clean, { round: 1 });
  coach.onUsage(card(bonus, "p1"));
  await coach.onCombatEnd(clean);
  assert.equal(summaries().length, before + 1, "nothing missed, no card");
});

test("GM: a combat a usedtp self-test made posts no summary when it ends; a normal one with the same turns does", async () => {
  fresh();
  env.as("gm");
  const { actor } = hero();
  const sandbox = UsedtpLogger.selfTest;
  const isSandbox = sandbox.isSandbox;
  const testCombat = combatFor(actor);
  // The kit's logger stub says nothing is a sandbox; here only this combat is, as usedtp Logger says of a combat on its test scene.
  sandbox.isSandbox = doc => doc?.id === testCombat.id;
  try {
    const before = summaries().length;
    coach.onCombatUpdate(testCombat, { round: 1 });
    coach.onCombatUpdate(testCombat, { round: 2 });
    assert.ok(coach.rowsFor(testCombat.id)[0]?.missed > 0, "its turns are still recorded while it runs");
    await coach.onCombatEnd(testCombat);
    assert.equal(summaries().length, before, "no summary for the self-test combat");
    assert.equal(coach.rowsFor(testCombat.id).length, 0, "record dropped");

    const real = combatFor(actor);
    coach.onCombatUpdate(real, { round: 1 });
    coach.onCombatUpdate(real, { round: 2 });
    await coach.onCombatEnd(real);
    assert.equal(summaries().length, before + 1, "a normal combat still gets its summary");
  } finally { sandbox.isSandbox = isSandbox; }
});

test("GM: a player's client and a GM with the summary off post nothing", async () => {
  const { actor } = hero();
  for (const [who, off] of [["p1", false], ["gm", true]]) {
    fresh();
    env.as(who);
    cfg.coachSummary = !off;
    const combat = combatFor(actor);
    coach.onCombatUpdate(combat, { round: 1 });
    const before = summaries().length;
    await coach.onCombatEnd(combat);
    assert.equal(summaries().length, before, who);
  }
});

test("names in the summary are escaped", () => {
  const html = coach.summaryHtml([{ name: "<b>x</b>", turns: 1, missed: 0, options: [], heroicHeld: true }]);
  assert.match(html, /&lt;b&gt;x&lt;\/b&gt;<\/strong>: Held Heroic Inspiration all combat\./);
  assert.equal(coach.summaryHtml([]), null);
});

test("an error in a handler reaches the logger", () => {
  fresh();
  const bad = { id: "bad", get round() { throw new Error("boom"); } };
  coach.onCombatUpdate(bad, { round: 1 });
  assert.ok(env.logged.some(l => l.level === "error" && l.msg === "coach: turn change" && l.err?.message === "boom"));
});

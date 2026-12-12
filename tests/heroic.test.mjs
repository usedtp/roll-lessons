// Heroic Inspiration reminder (2024 PHB, Rules Glossary, Heroic Inspiration): a player character who has it can
// expend it to reroll any die immediately after rolling it, and must use the new roll.
import { test } from "node:test";
import assert from "node:assert/strict";
import { setup } from "./helpers/env.mjs";
import { installDom, lines } from "./helpers/dom.mjs";

const env = setup({ me: "p1", settings: { "dnd5e.challengeVisibility": "all", "dnd5e.attackRollVisibility": "hit" } });
installDom();
env.useLang();
const { cfg } = await import("../scripts/settings.mjs");
const { heroicLine, failedTest, FRESH_MS } = await import("../scripts/heroic.mjs");
const { injectPanels } = await import("../scripts/render.mjs");

const NOW = 1_000_000_000;
const hero = (o = {}) => env.actor({ name: "Test Hero", type: "character", owners: ["p1"], system: { attributes: { inspiration: true } }, ...o });

/** A d20 roll: kept die `d`, total `total`, target number `target`. */
const d20 = ({ d = 6, total = 9, target, mode = 0 } = {}) => ({
  total, dice: [{ total: d, faces: 20, number: 1, results: [{ result: d, active: true }] }],
  options: { target, advantageMode: mode }
});
const L = k => ({ v: 2, k, i: [], c: {} });
const msg = (actor, o = {}) => env.message({ author: "p1", actor, timestamp: NOW - 1000, ...o });
const show = (m, roll, kind = "save") => heroicLine(m, roll, L(kind), NOW);
const text = node => (node ? lines(node).join(" | ") : "");

test("a failed save by a character with Heroic Inspiration shows the reminder with the modifier to add", () => {
  const node = show(msg(hero()), d20({ d: 6, total: 9, target: 13 }));
  assert.ok(node, "no line");
  assert.match(text(node), /Heroic Inspiration: you can reroll this d20/);
  assert.match(text(node), /roll a d20 and add 3\. That is the new total/, text(node));
  assert.match(text(node), /must use the new roll/, "beginner shows the rule");
});

test("a successful save shows nothing", () => {
  assert.equal(show(msg(hero()), d20({ total: 15, target: 13 })), null);
});

test("no Heroic Inspiration, no reminder", () => {
  assert.equal(show(msg(hero({ system: { attributes: { inspiration: false } } })), d20({ target: 13 })), null);
});

test("an NPC never gets the reminder: the rule is for player characters", () => {
  assert.equal(show(msg(hero({ type: "npc" })), d20({ target: 13 })), null);
});

test("a check with no DC shows nothing, because nobody can tell it failed", () => {
  assert.equal(show(msg(hero()), d20({ total: 3 }), "skill"), null);
});

test("initiative is not a test with a success or failure", () => {
  assert.equal(show(msg(hero()), d20({ total: 3, target: 10 }), "initiative"), null);
});

test("a failed death saving throw (below 10) shows the reminder", () => {
  assert.ok(show(msg(hero()), d20({ d: 4, total: 4, target: 10 }), "death"));
});

test("a card older than two minutes (a reload) shows nothing: the reroll is only right after the roll", () => {
  const m = msg(hero(), { timestamp: NOW - FRESH_MS - 1 });
  assert.equal(show(m, d20({ target: 13 })), null);
  const missing = msg(hero(), { timestamp: undefined });
  assert.equal(show(missing, d20({ target: 13 })), null);
});

test("another player who does not own the character sees nothing; the GM does", () => {
  const m = msg(hero());
  try {
    env.as("p2");
    assert.equal(show(m, d20({ target: 13 })), null);
    env.as("gm");
    assert.ok(show(m, d20({ target: 13 })));
  } finally { env.as("p1"); }
});

test("a card whose author does not own the speaker gets no reminder", () => {
  const m = env.message({ author: "p2", actor: hero(), timestamp: NOW - 1000 });
  assert.equal(show(m, d20({ target: 13 })), null);
});

test("an owner who may not see the DC is not told the save failed", async () => {
  const a = hero({ owners: ["p1", "p2"] });
  const m = env.message({ author: "p1", actor: a, timestamp: NOW - 1000 });
  await game.settings.set("dnd5e", "challengeVisibility", "none");
  try {
    env.as("p2");
    assert.equal(failedTest(m, d20({ target: 13 }), L("save")), null);
    assert.equal(show(m, d20({ target: 13 })), null);
  } finally {
    env.as("p1");
    await game.settings.set("dnd5e", "challengeVisibility", "all");
  }
});

test("an attack that misses every target shows the reminder", () => {
  const m = msg(hero(), { system: { targets: [{ name: "Test Goblin", ac: 15 }, { name: "Test Orc", ac: 13 }] } });
  assert.ok(show(m, d20({ d: 8, total: 12 }), "attack"));
});

test("an attack that hits one target shows nothing", () => {
  const m = msg(hero(), { system: { targets: [{ name: "Test Goblin", ac: 15 }, { name: "Test Orc", ac: 12 }] } });
  assert.equal(show(m, d20({ d: 8, total: 12 }), "attack"), null);
});

test("an attack with no target shows nothing", () => {
  assert.equal(show(msg(hero(), { system: { targets: [] } }), d20({ total: 3 }), "attack"), null);
});

test("a natural 1 misses even when the total reaches the Armor Class; a natural 20 hits", () => {
  const m = msg(hero(), { system: { targets: [{ name: "Test Goblin", ac: 10 }] } });
  assert.ok(show(m, d20({ d: 1, total: 12 }), "attack"));
  assert.equal(show(m, d20({ d: 20, total: 25 }), "attack"), null);
});

test("when the attack result is hidden from the player, nothing is shown", async () => {
  const m = msg(hero(), { system: { targets: [{ name: "Test Goblin", ac: 15 }] } });
  await game.settings.set("dnd5e", "attackRollVisibility", "none");
  try { assert.equal(show(m, d20({ d: 8, total: 12 }), "attack"), null); }
  finally { await game.settings.set("dnd5e", "attackRollVisibility", "hit"); }
});

test("with Advantage the reminder says to reroll one of the two d20s and keep the higher", () => {
  const node = show(msg(hero()), d20({ d: 6, total: 8, target: 13, mode: 1 }));
  assert.match(text(node), /Keep the higher die as before \(Advantage\), then add 2/, text(node));
});

test("a negative modifier reads as subtract", () => {
  assert.match(text(show(msg(hero()), d20({ d: 9, total: 7, target: 13 }))), /roll a d20 and subtract 2/);
});

test("Advanced detail drops the rule sentence and keeps the how-to", () => {
  cfg.detail = "advanced";
  try {
    const t = text(show(msg(hero()), d20({ target: 13 })));
    assert.doesNotMatch(t, /must use the new roll/);
    assert.match(t, /To use it/);
  } finally { cfg.detail = "beginner"; }
});

test("the world setting turns the reminder off", () => {
  cfg.heroicReminder = false;
  try { assert.equal(show(msg(hero()), d20({ target: 13 })), null); }
  finally { cfg.heroicReminder = true; }
});

test("on the card the reminder sits right under the roll, once, even when the card is drawn again", () => {
  const m = env.message({ author: "p1", actor: hero(), timestamp: Date.now(), rolls: [{ ...d20({ target: 13 }), options: { target: 13, rollLessons: L("save") } }] });
  const html = document.createElement("div");
  const anchor = document.createElement("div");
  anchor.className = "dice-roll";
  html.append(anchor);
  injectPanels(m, html);
  injectPanels(m, html);
  const kids = html.children.map(c => c.className);
  assert.equal(kids.filter(c => c === "rl-heroic").length, 1, kids.join(","));
  assert.equal(kids[1], "rl-heroic", `order: ${kids.join(",")}`);
});

test("players see the reminder even when breakdowns are for the GM only", () => {
  cfg.visibility = "gm";
  try {
    const m = env.message({ author: "p1", actor: hero(), timestamp: Date.now(), rolls: [{ ...d20({ target: 13 }), options: { target: 13, rollLessons: L("save") } }] });
    const html = document.createElement("div");
    const anchor = document.createElement("div");
    anchor.className = "dice-roll";
    html.append(anchor);
    injectPanels(m, html);
    assert.deepEqual(html.children.map(c => c.className), ["dice-roll", "rl-heroic"]);
  } finally { cfg.visibility = "all"; }
});

test("the self-test card carries a timestamp, so the freshness check lets its reminder through", async () => {
  // Live run on 1.17.0: a message that is never created has timestamp null, and the step saw no reminder.
  const { testCard, lineText } = await import("../scripts/selftest-heroic.mjs");
  const data = testCard(hero(), []);
  assert.equal(typeof data.timestamp, "number");
  assert.ok(Math.abs(Date.now() - data.timestamp) < FRESH_MS);
  const line = show(msg(hero()), d20({ d: 6, total: 9, target: 13 }));
  assert.match(lineText(line), /reroll this d20 .*add 3/);
  assert.equal(lineText(null), "");
});

// Breakdowns for rolls typed in chat (/roll), made by a macro, or written inline ([[...]]).
import { test } from "node:test";
import assert from "node:assert/strict";
import { setup } from "./helpers/env.mjs";
import { installDom, lines } from "./helpers/dom.mjs";

const env = setup({ me: "p1" });
installDom();
env.useLang();
const { cfg } = await import("../scripts/settings.mjs");
const { RuleBook } = await import("../scripts/rules.mjs");
const { typedBody, typedRolls, isPlainRoll, inlineRoll } = await import("../scripts/typed.mjs");
const { injectPanels } = await import("../scripts/render.mjs");
await RuleBook.load();

const die = (number, faces, results, modifiers = []) => ({
  number, faces, modifiers,
  results: results.map(r => (typeof r === "number" ? { result: r, active: true } : r)),
  total: results.filter(r => typeof r === "number" || (r.active && !r.discarded)).reduce((a, r) => a + (typeof r === "number" ? r : r.result), 0)
});
const op = operator => ({ operator });
const num = number => ({ number });
const roll = (formula, total, terms, options = {}) => Roll.fromData({ formula, total, terms, options });
const text = node => lines(node).join(" | ");

test("1d20 + 5 shows the die, the typed number and the total", () => {
  const t = text(typedBody(roll("1d20 + 5", 19, [die(1, 20, [14]), op("+"), num(5)])));
  assert.match(t, /14 \| 1d20: rolled 14/, t);
  assert.match(t, /\+5 \| Number in the formula/, t);
  assert.match(t, /19 \| Total/, t);
  assert.match(t, /cannot|not which rules/, "beginner says why sources are missing");
});

test("2d20kh is explained as Advantage, with the kept and dropped dice", () => {
  const r = roll("2d20kh + 3", 20, [die(2, 20, [17, { result: 5, active: false, discarded: true }], ["kh"]), op("+"), num(3)]);
  const t = text(typedBody(r));
  assert.match(t, /2d20kh: kept 17, dropped 5/, t);
  assert.match(t, /keep the highest die/, t);
  assert.match(t, /how Advantage works/, t);
});

test("2d20kl is explained as Disadvantage", () => {
  const r = roll("2d20kl", 5, [die(2, 20, [5, { result: 17, active: false, discarded: true }], ["kl"])]);
  assert.match(text(typedBody(r)), /how Disadvantage works/);
});

test("subtracted numbers and dice keep their sign", () => {
  const t = text(typedBody(roll("10 - 1d4 - 2", 5, [num(10), op("-"), die(1, 4, [3]), op("-"), num(2)])));
  assert.match(t, /\+10 \| Number in the formula/, t);
  assert.match(t, /-3 \| -1d4: rolled 3/, t);
  assert.match(t, /-2 \| Number in the formula/, t);
});

test("a formula that multiplies says the rows do not add up", () => {
  const t = text(typedBody(roll("1d6 * 2", 8, [die(1, 6, [4]), op("*"), num(2)])));
  assert.match(t, /Multiplied or divided/, t);
});

test("a bracketed or function part shows its value", () => {
  const t = text(typedBody(roll("1d20 + (2 + 3)", 15, [die(1, 20, [10]), op("+"), { formula: "(2 + 3)", total: 5, terms: [] }])));
  assert.match(t, /\+5 \| Calculated part: \(2 \+ 3\)/, t);
});

test("Advanced detail leaves out the explanations", () => {
  cfg.detail = "advanced";
  try {
    const t = text(typedBody(roll("2d20kh + 5", 22, [die(2, 20, [17, { result: 4, active: false, discarded: true }], ["kh"]), op("+"), num(5)])));
    assert.doesNotMatch(t, /Typed roll|how Advantage works|Check it against/, t);
    assert.match(t, /keep the highest die/, "the dice modifier is still named");
  } finally { cfg.detail = "beginner"; }
});

test("only plain rolls with no Roll Lessons stamp count as typed", () => {
  assert.equal(isPlainRoll(new Roll("1d20")), true, "a macro's new Roll()");
  assert.equal(isPlainRoll(new CONFIG.Dice.BasicRoll("1d20")), true, "a /roll in a dnd5e world is a BasicRoll");
  assert.equal(isPlainRoll(new CONFIG.Dice.D20Roll("1d20")), false);
  assert.equal(isPlainRoll(new CONFIG.Dice.DamageRoll("1d6")), false);
  assert.equal(isPlainRoll(new Roll("1d20", {}, { rollLessons: { v: 2 } })), false);
});

test("roll table draws, non-roll cards and the setting off get no typed panel", () => {
  const r = roll("1d100", 37, [die(1, 100, [37])]);
  assert.deepEqual(typedRolls(env.message({ rolls: [r] })), [0]);
  assert.deepEqual(typedRolls(env.message({ rolls: [r], flags: { core: { RollTable: "RollTable.abc" } } })), []);
  assert.deepEqual(typedRolls(env.message({ rolls: [] })), []);
  cfg.typedRolls = false;
  try { assert.deepEqual(typedRolls(env.message({ rolls: [r] })), []); } finally { cfg.typedRolls = true; }
});

/** A rendered card: .message-content holding one .dice-roll per roll and optional inline roll links. */
function card(rollCount, inline = []) {
  const html = document.createElement("div");
  const content = document.createElement("div");
  content.className = "message-content";
  html.append(content);
  for (let i = 0; i < rollCount; i++) { const d = document.createElement("div"); d.className = "dice-roll"; content.append(d); }
  for (const { data, shown = "14" } of inline) {
    const a = document.createElement("a");
    a.className = "inline-roll inline-result";
    if (data !== undefined) a.dataset.roll = data;
    a.textContent = shown;
    content.append(a);
  }
  return { html, content };
}
const panelsIn = node => node.querySelectorAll(".roll-lessons");

test("a /roll card gets one typed panel under its roll, also when drawn again", () => {
  const m = env.message({ rolls: [roll("1d20 + 5", 19, [die(1, 20, [14]), op("+"), num(5)])] });
  const { html, content } = card(1);
  injectPanels(m, html);
  injectPanels(m, html);
  assert.equal(panelsIn(html).length, 1);
  assert.deepEqual(content.children.map(c => c.className), ["dice-roll", "roll-lessons rl-typed-panel"]);
});

test("the typed panel builds its body when opened, with no report buttons", async () => {
  cfg.expanded = true;
  try {
    const m = env.message({ rolls: [roll("1d20 + 5", 19, [die(1, 20, [14]), op("+"), num(5)])] });
    const { html } = card(1);
    injectPanels(m, html);
    await RuleBook.ready;
    await env.settle();
    const [panel] = panelsIn(html);
    assert.match(text(panel), /1d20: rolled 14/, text(panel));
    assert.equal(panel.querySelectorAll(".rl-report").length, 0);
  } finally { cfg.expanded = false; }
});

test("a dnd5e roll keeps its own panel and gets no typed one", () => {
  const stamped = roll("1d20 + 5", 19, [die(1, 20, [14]), op("+"), num(5)], { rollLessons: { v: 2, k: "check", i: [], c: {} } });
  const { html } = card(1);
  injectPanels(env.message({ rolls: [stamped] }), html);
  assert.equal(html.querySelectorAll(".rl-typed-panel").length, 0);
  assert.equal(panelsIn(html).length, 1);
});

test("with breakdowns for the GM only, a player sees no typed panel", () => {
  cfg.visibility = "gm";
  try {
    const { html } = card(1);
    injectPanels(env.message({ rolls: [roll("1d20", 14, [die(1, 20, [14])])] }), html);
    assert.equal(panelsIn(html).length, 0);
  } finally { cfg.visibility = "all"; }
});

const inlineData = { class: "Roll", formula: "1d20 + 2", total: 16, evaluated: true, terms: [die(1, 20, [14]), op("+"), num(2)] };

test("an inline roll gets a panel after the message text, named by its formula and total", () => {
  const { html, content } = card(0, [{ data: encodeURIComponent(JSON.stringify(inlineData)) }]);
  injectPanels(env.message({ content: "Hits for [[1d20 + 2]]" }), html);
  injectPanels(env.message({ content: "Hits for [[1d20 + 2]]" }), html);
  const panels = panelsIn(html);
  assert.equal(panels.length, 1);
  assert.equal(content.children.at(-1), panels[0], "panel is last in the message content");
  assert.match(panels[0].children[0].textContent, /inline roll 1d20 \+ 2 = 16/);
});

test("inline roll data written with escape() is read too", () => {
  const a = { dataset: { roll: escape(JSON.stringify(inlineData)) }, textContent: "16" };
  assert.equal(inlineRoll(a)?.total, 16);
});

test("a hidden inline roll (???), one with no data, or with broken data gets no panel", () => {
  assert.equal(inlineRoll({ dataset: { roll: encodeURIComponent(JSON.stringify(inlineData)) }, textContent: "???" }), null);
  assert.equal(inlineRoll({ dataset: {}, textContent: "16" }), null);
  assert.equal(inlineRoll({ dataset: { roll: "%7Bnot json" }, textContent: "16" }), null);
  const { html } = card(0, [{ data: undefined }]);
  injectPanels(env.message({ content: "x" }), html);
  assert.equal(panelsIn(html).length, 0);
});

test("the self-test reads a panel with a space between a row's number and its label", async () => {
  // Real textContent runs them together ("+3Number in the formula"); the live "typed" step failed on that.
  const { words } = await import("../scripts/selftest-typed.mjs");
  const body = typedBody(roll("2d20kh + 3", 17, [die(2, 20, [14, { result: 3, active: false, discarded: true }], ["kh"]), op("+"), num(3)]));
  assert.doesNotMatch(body.textContent, /\+3 Number/);
  assert.match(words(body), /\+3 Number in the formula/);
  assert.match(words(body), /2d20kh: kept 14, dropped 3/);
});

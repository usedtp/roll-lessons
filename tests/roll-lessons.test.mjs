// Node tests for Roll Lessons logic that does not need a browser. Run: npm test
import fs from "node:fs";
import { test } from "node:test";
import assert from "node:assert/strict";

let fetchPlan = [];
const fetched = [];
const hooks = [];
let rid = 0;
globalThis.foundry = { utils: {
  getRoute: p => `/${p}`,
  getProperty: (o, k) => k.split(".").reduce((c, x) => c?.[x], o),
  randomID: (n = 16) => `id${String(++rid).padStart(n - 2, "0")}`.slice(0, n)
} };
globalThis.Hooks = { callAll: (n, s) => hooks.push([n, s]), on() {}, once() {} };
const notices = [];
globalThis.ui = { notifications: { warn() {}, info: m => notices.push(m) } };
globalThis.CONFIG = { DND5E: { currencies: { pp: { conversion: 0.1 }, gp: { conversion: 1 }, ep: { conversion: 2 }, sp: { conversion: 10 }, cp: { conversion: 100 } }, abilities: { int: { label: "Intelligence" }, wis: { label: "Wisdom" }, cha: { label: "Charisma" }, dex: { label: "Dexterity" }, str: { label: "Strength" } }, skills: { arc: { label: "Arcana" } } } };
const store = new Map();
globalThis.localStorage = { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)), removeItem: k => store.delete(k) };
const uuids = new Map();
globalThis.fromUuidSync = u => uuids.get(u) ?? null;
// Node 22 provides navigator.userAgent.
globalThis.game = {
  modules: { get: () => ({ version: "1.6.0" }) },
  settings: { get: () => "" },
  i18n: { localize: k => k, format: (k, d) => `${k} ${JSON.stringify(d)}` },
  user: { id: "player1", name: "test", isGM: false }, users: { activeGM: null }, version: "14.369", system: { version: "6.0.6" },
  socket: { emit() {}, on() {} }
};
globalThis.fetch = async url => {
  fetched.push(url);
  const next = fetchPlan.shift() ?? "ok";
  if (next === "ok") return { ok: true, status: 200, json: async () => JSON.parse(fs.readFileSync(new URL("../data/rules.json", import.meta.url))) };
  return { ok: false, status: 404, json: async () => ({}) };
};
globalThis.Roll = class {
  constructor(f) { this.f = f; }
  static replaceFormulaData(f, data) { return f.replace(/@([\w.-]+)/g, (_, p) => String(p.split(".").reduce((c, x) => c?.[x], data) ?? 0)); }
  static safeEval(f) { return Function("max", "min", "floor", "ceil", `return (${f})`)(Math.max, Math.min, Math.floor, Math.ceil); }
  evaluateSync() { return { total: Roll.safeEval(this.f) }; }
};

const { RuleBook } = await import("../scripts/rules.mjs");
const { trueStrikeLesson } = await import("../scripts/truestrike.mjs");
const { repairParts, buildLessons } = await import("../scripts/breakdown.mjs");
const { isEmptyRoll, flatTotal, diceSigns } = await import("../scripts/render.mjs");
const { signedDiceTotal, batchPath } = await import("../scripts/log.mjs");
const { resolve, describeFormula, pickSentence, conditionClauses, plainText } = await import("../scripts/text.mjs");
const { appliedEarly, normalizeKey, explainReason } = await import("../scripts/effects.mjs");
const report = await import("../scripts/report.mjs");
const { review } = await import("../scripts/review.mjs");

let pass = 0;
const failures = [];
const ok = (c, m) => c ? pass++ : failures.push(m);
const eq = (a, b, m) => ok(JSON.stringify(a) === JSON.stringify(b), `${m}: ${JSON.stringify(a)} !== ${JSON.stringify(b)}`);

// Rule book loading
fetchPlan = ["ok"];
ok(await RuleBook.load() === true && RuleBook.status.state === "ok", "rules load");
ok(fetched.at(-1).endsWith("rules.json?v=1.6.0"), `cache-busting url ${fetched.at(-1)}`);
ok(RuleBook.status.count > 50 && "cantripUpgrade" in RuleBook.data, "rules count and new key");
ok(hooks.some(([n, s]) => n === "roll-lessons.rulesLoaded" && s.state === "ok"), "rulesLoaded hook");
fetchPlan = ["404", "ok"];
ok(await RuleBook.load() === true && RuleBook.status.state === "ok", "retry after one failure");
const keep = RuleBook.data;
fetchPlan = ["404", "404"];
ok(await RuleBook.load() === false && RuleBook.status.state === "failed" && RuleBook.status.error === "HTTP 404", "fails after two attempts with reason");
ok(RuleBook.data === keep, "failed reload keeps previous rules");
fetchPlan = ["ok"];
await RuleBook.load();

// Repair of parts split inside brackets (Automated Conditions 5e)
eq(repairParts(["(floor((@details.level", "1) / 6))d6"]), ["(floor((@details.level + 1) / 6))d6"], "True Strike parts rejoined");
const balanced = ["1d8", "@mod"];
ok(repairParts(balanced) === balanced, "balanced parts untouched");
eq(repairParts(["1d6[fire]", "(1", "2)d4", "@mod"]), ["1d6[fire]", "(1 + 2)d4", "@mod"], "only broken parts merged");
eq(repairParts(["@mod"]), ["@mod"], "single part");

// Breakdown
const data = { details: { level: 1 }, mod: 4 };
const ts = buildLessons({ subject: {} }, { parts: ["(floor((@details.level", "1) / 6))d6"], data, options: { type: "radiant" } }, "damage");
eq(ts.pp, ["(floor((@details.level + 1) / 6))d6"], "True Strike stored part repaired");
ok(ts.i.length === 1 && ts.i[0][0] === "cantripUpgrade", `True Strike labelled Cantrip Upgrade: ${JSON.stringify(ts.i)}`);
ok(!ts.i.some(i => i[0] === "notFromRules"), "no 'not from rules' row");
const cb = buildLessons({ subject: {} }, { parts: ["1d8", "@mod"], data, options: { type: "piercing" } }, "damage");
eq(cb.i.map(i => i[0]), ["dmgBase", "mod.damage"], "crossbow damage unchanged");

// Zero-only damage rolls
class DamageRoll { constructor(o) { Object.assign(this, o); } }
const die = (number, total) => ({ number, faces: 6, total });
ok(isEmptyRoll(new DamageRoll({ dice: [die(0, 0)], terms: [die(0, 0)], total: 0 })), "0d6 is empty");
ok(!isEmptyRoll(new DamageRoll({ dice: [die(1, 4)], terms: [die(1, 4)], total: 4 })), "1d6 is not empty");
ok(!isEmptyRoll(new DamageRoll({ dice: [die(0, 0)], terms: [die(0, 0), { operator: "+" }, { number: 2 }], total: 2 })), "0d6 + 2 is not empty");
class D20Roll { constructor(o) { Object.assign(this, o); } }
ok(!isEmptyRoll(new D20Roll({ dice: [die(0, 0)], terms: [], total: 0 })), "attack rolls never hidden");

// Roll log: subtracted dice
const terms = [{ faces: 20, total: 11 }, { operator: "+" }, { number: 3 }, { operator: "-" }, { faces: 4, total: 1 }];
ok(signedDiceTotal({ terms }) === 10, "1d20 + 3 - 1d4 counts the d4 as negative");

// 1.5.0: nested @references (Thaumaturge showed +1 instead of +3)
const wis3 = { ruleBonus: "(max(1,@abilities.wis.mod))", abilities: { wis: { mod: 3 } } };
ok(resolve("@ruleBonus", wis3) === 3, `nested @ref resolves to 3: ${resolve("@ruleBonus", wis3)}`);
ok(resolve("@ruleBonus", { ruleBonus: "-1d4" }) === "-1d4", "dice bonus kept as formula");
eq(describeFormula("(max(1,@abilities.wis.mod))"), "Wisdom modifier, minimum +1", "formula in words");
ok(describeFormula("2") === null, "plain number needs no words");

// 1.5.0: effect keys dnd5e 6 redirects
eq(normalizeKey("system.bonuses.abilities.save"), "system.rolls.ability.save.bonus", "legacy save key");
eq(normalizeKey("system.skills.arc.bonuses.check"), "system.skills.arc.roll.bonus", "legacy skill key");
eq(normalizeKey("system.abilities.int.bonuses.save"), "system.abilities.int.save.roll.bonus", "legacy ability save key");

// 1.5.0: effect attribution. Fixture text is written for the test, not quoted from a book.
const kara = { documentName: "Actor", name: "Kara", uuid: "Actor.kara", id: "kara" };
const sliverText = "<p>You try to sliver the mind of one creature you can see within range. The target must succeed on an Intelligence saving throw or take 1d6 Psychic damage and subtract 1d4 from the next saving throw it makes before the end of your next turn.</p><p><strong>Cantrip Upgrade.</strong> The damage increases by 1d6 when you reach levels 5 (2d6), 11 (3d6), and 17 (4d6).</p>";
const msItem = { documentName: "Item", name: "Mind Sliver", uuid: "Actor.kara.Item.ms", actor: kara, system: { description: { value: sliverText }, properties: new Set() } };
const msAct = { documentName: "Activity", uuid: "Actor.kara.Item.ms.Activity.save1", item: msItem };
uuids.set(msAct.uuid, msAct);
const mara = { documentName: "Actor", name: "Mara", uuid: "Actor.mara", id: "mara", items: [],
  system: { abilities: { int: { mod: 3, save: { prof: { multiplier: 0 } }, check: { prof: { multiplier: 0 } } }, wis: { mod: 3 } }, skills: { arc: { prof: { multiplier: 0 } } }, attributes: { prof: 2 } },
  appliedEffects: [] };
const slivered = { name: "Slivered", uuid: "Actor.mara.ActiveEffect.sl", origin: msAct.uuid, description: "", duration: { value: 1, units: "rounds" },
  changes: [{ key: "system.bonuses.abilities.save", type: "add", value: "-1d4" }], statuses: new Set(), _stats: { createdTime: 2000 }, flags: {} };
const order = { documentName: "Item", name: "Divine Order", uuid: "Actor.mara.Item.do", actor: mara, system: { properties: new Set(), description: { value: "<p>Thaumaturge. You know one extra cantrip from the Cleric spell list. In addition, your mystical connection to the divine gives you a bonus to your Intelligence (Arcana or Religion) checks. The bonus equals your Wisdom modifier (minimum of +1).</p>" } } };
const thaum = { name: "Thaumaturge", uuid: "Actor.mara.Item.do.ActiveEffect.th", parent: order, description: "", duration: {}, statuses: new Set(), flags: {},
  changes: [{ key: "system.skills.arc.bonuses.check", type: "add", value: "(max(1,@abilities.wis.mod))" }] };
mara.appliedEffects = [slivered, thaum];

const sv = buildLessons({ subject: mara, ability: "int" }, { parts: ["@mod", "@ruleBonus"], data: { mod: 3, ruleBonus: "-1d4" }, options: {} }, "save");
const pen = sv.i.find(i => i[0] === "rulePenalty");
ok(pen, `save penalty row: ${JSON.stringify(sv.i)}`);
eq(pen?.[2], "Slivered, from Kara's Mind Sliver", "penalty names effect and source");
eq(pen?.[4]?.[0]?.s, "Subtract 1d4 from the next saving throw it makes before the end of Kara's next turn.", "rule sentence from the spell, caster named");
eq(pen?.[4]?.[0]?.d, "1 round", "duration");
ok(pen?.[4]?.[0]?.w?.includes("once") && pen?.[4]?.[0]?.x1 === 1, "one-roll effect flagged");
ok(!sv.i.some(i => i[4]?.some(e => e.n === "Thaumaturge")), "skill bonus not attached to a save");

slivered.flags = { "roll-lessons": { usedBy: "msg1" } };
const sv2 = buildLessons({ subject: mara, ability: "int" }, { parts: ["@mod", "@ruleBonus"], data: { mod: 3, ruleBonus: "-1d4" }, options: {} }, "save");
ok(sv2.i.find(i => i[0] === "rulePenalty")?.[4]?.[0]?.w?.includes("used"), "already-used effect warned");
slivered.flags = {};

const ex = pen?.[4]?.[0] ?? {};
const cast = { activity: msAct.uuid, item: msItem.uuid };
ok(appliedEarly(ex, { ...cast, castAt: 1000 }) === "yes", "applied after this casting: too early");
ok(appliedEarly(ex, { ...cast, castAt: 3000 }) === false, "applied by an earlier casting: fine");
ok(appliedEarly(ex, cast) === "maybe", "casting time unknown: maybe");
ok(appliedEarly(ex, { activity: "Actor.x.Item.y.Activity.z", item: "Actor.x.Item.y" }) === false, "other spell: no warning");

const sk = buildLessons({ subject: mara, ability: "int", skill: "arc" }, { parts: ["@mod", "@ruleBonus"], data: { mod: 3, ...wis3 }, options: {} }, "skill");
const th = sk.i.find(i => i[0] === "ruleBonus");
ok(th?.[1] === 3, `Thaumaturge value 3: ${JSON.stringify(th)}`);
eq(th?.[2], "Thaumaturge, from Divine Order", "Thaumaturge source");
ok(/Arcana or Religion/.test(th?.[4]?.[0]?.s ?? "") && /minimum of \+1/.test(th?.[4]?.[0]?.s ?? ""), `Thaumaturge sentence: ${th?.[4]?.[0]?.s}`);
eq(th?.[4]?.[0]?.f, "Wisdom modifier, minimum +1", "Thaumaturge amount in words");
ok(!sk.i.some(i => i[4]?.some(e => e.n === "Slivered")), "save penalty not attached to a skill check");

// Sentence picking and condition text
ok(pickSentence("You bless up to three creatures within range. Whenever a target makes an attack roll or a saving throw before the spell ends, the target adds 1d4 to the attack roll or save.", { kind: "save", amount: "1d4" })?.startsWith("Whenever a target"), "Bless sentence kept whole");
ok(pickSentence("A plain description with no rules.", { kind: "save", amount: "2" }) === null, "no sentence when nothing fits");
eq(conditionClauses("Attack rolls against you have Disadvantage, and your attack rolls have Advantage.", "attack"), "Your attack rolls have Advantage.", "condition clause for own attack");
eq(conditionClauses("You have Disadvantage on attack rolls and ability checks.", "check"), "You have Disadvantage on attack rolls and ability checks.", "poisoned check");
eq(plainText("<p>It&rsquo;s @UUID[Compendium.x.y]{Bless}.</p>"), "It's Bless.", "plain text from HTML");

const poisoned = { name: "Poisoned", uuid: "Actor.f.ActiveEffect.p", statuses: new Set(["poisoned"]), description: "<p>See the rules.</p>", duration: {}, flags: {}, changes: [] };
eq(explainReason(poisoned, mara, "attack").s, "You have Disadvantage on attack rolls and ability checks.", "condition reason uses the condition rule text");

// Render cross-check counts bracketed terms ("Added after" false row in 1.4.0)
const maraRoll = { terms: [{ faces: 20, total: 11 }, { operator: "+" }, { number: 3, total: 3 }, { operator: "+" }, { total: 3, dice: [] }] };
ok(flatTotal(maraRoll) === 6, `flat total counts (max(1,3)): ${flatTotal(maraRoll)}`);
ok(flatTotal({ terms: [{ faces: 20, total: 9 }, { operator: "+" }, { number: 3 }, { operator: "-" }, { faces: 4, total: 2 }] }) === 3, "subtracted dice ignored by flat total");

eq(diceSigns("1d4 + -1d4"), [1, -1], "mixed bonus and penalty dice keep their signs");
eq(diceSigns("(floor((@details.level + 1) / 6))d6 + 2d8"), [1, 1], "bracketed dice count positive");

// Batch log files
eq(batchPath(new Date("2026-10-13T04:05:06Z"), 7, "ab12"), { dir: "roll-lessons-logs/2026-10-13", name: "040506-007-ab12.json" }, "batch file name");

// Reports go through usedtp Logger (1.6.0)
const sent = [];
const { log } = await import("../scripts/diag.mjs");
const fallbackLogger = log();
ok(typeof fallbackLogger.report === "function" && typeof fallbackLogger.unclear === "function", "fallback logger when usedtp Logger is missing");
game.modules.get = id => (id === "usedtp-logger" ? { api: { register: (mod, opts) => ({ mod, title: opts.title, report: async (cat, payload) => { sent.push({ cat, ...payload }); return "sent"; }, unclear() {}, error() {}, debug() {}, info() {} }) } } : { version: "1.6.0" });
ok(log().mod === "roll-lessons" && log().title === "Roll Lessons", "registered with usedtp Logger");
const msg = { id: "m1", speaker: { alias: "Mara" } };
const ctx = { message: msg, index: 0, roll: { formula: "1d20 + 3", total: 14 }, L: sv, panel: null };
eq(report.reportContext({ ...ctx, text: "x", rows: ["-1d4 Penalty"] }), { messageId: "m1", roll: 0, kind: "save", formula: "1d20 + 3", total: 14, rows: ["-1d4 Penalty"], panel: "x", lessons: sv }, "report context");
ok(await report.sendReport("unclear", ctx, { rows: ["-1d4 Penalty"], comment: "a".repeat(600) }) === "sent", "report sent through usedtp Logger");
ok(sent[0]?.cat === "unclear" && sent[0].comment.length === 500 && sent[0].context.messageId === "m1" && sent[0].context.rows[0] === "-1d4 Penalty", `report payload ${JSON.stringify(sent[0]?.context?.rows)}`);
await report.sendReport("bogus", ctx, {});
ok(sent[1]?.cat === "error", "unknown category sent as error");

// Review (roll log flags; reports in logs written before 1.6.0)
const oldRep = { type: "report", id: "r1", category: "unclear", kind: "save", rows: [], lessons: sv };
const rv = review([
  { message: "a", kind: "skill", items: [{ key: "notFromRules", value: 2, how: "x" }], unaccounted: 2 },
  { message: "b", kind: "save", items: [{ key: "rulePenalty", value: "-1d4", how: "l", ex: [{ n: "Hex" }] }], unaccounted: 0 },
  oldRep, { ...oldRep }
]);
ok(rv.counts.rolls === 2 && rv.counts.flagged === 2 && rv.counts.reports === 1 && rv.counts.unclear === 1, `review counts ${JSON.stringify(rv.counts)}`);
ok(rv.flags[1].why.includes("no sentence: Hex"), "effect without sentence flagged");

// 1.5.1: True Strike swaps the attack ability; a missing ability modifier is flagged
const tsSpell = { documentName: "Item", name: "True Strike", uuid: "Actor.cy.Item.ts", system: { properties: new Set(), description: { value: "<p>Guided by a flash of magical insight, you make one attack with the weapon used in the spell's casting. The attack uses your spellcasting ability for the attack and damage rolls instead of using Strength or Dexterity.</p>" } } };
const cyr = { documentName: "Actor", name: "Cy", uuid: "Actor.cy", id: "cy", items: [], appliedEffects: [], effects: [],
  system: { abilities: { str: { mod: 0 }, dex: { mod: 2 }, cha: { mod: 4 } }, attributes: { prof: 2, spellcasting: "cha" } } };
tsSpell.actor = cyr;
const tsAct = { documentName: "Activity", uuid: "Actor.cy.Item.ts.Activity.e", item: tsSpell };
uuids.set(tsAct.uuid, tsAct);
const ench = { name: "True Strike", type: "enchantment", disabled: false, active: true, origin: tsAct.uuid, description: "", duration: {}, statuses: new Set(), flags: {},
  changes: [{ key: "activities[attack].attack.ability", value: "spellcasting" }] };
const xbowItem = { name: "Light Crossbow (True Strike)", type: "weapon", effects: [ench], system: { identifier: "light-crossbow", type: { value: "simpleR" }, properties: new Set(), prof: { multiplier: 1 } } };
const tsAtk = buildLessons({ subject: { item: xbowItem, actor: cyr, attack: { ability: "spellcasting" } } }, { parts: ["@mod", "@prof"], data: { mod: 4, prof: 2 }, options: { ability: "cha" } }, "attack");
const tsMod = tsAtk.i.find(i => i[0] === "mod.attack");
ok(tsAtk.c.ab === "effect" && /spellcasting ability/.test(tsMod?.[4]?.[0]?.s ?? ""), `True Strike explained on the modifier row: ${JSON.stringify(tsMod)}`);
const noMod = buildLessons({ subject: { item: xbowItem, actor: cyr, attack: { ability: "spellcasting" } } }, { parts: ["@prof"], data: { prof: 2 }, options: { ability: "" } }, "attack");
eq(noMod.i[0], ["mod.missing", 0, "expected Charisma +4", "l"], "missing ability modifier flagged with the expected one");
const bow = { name: "Shortbow", type: "weapon", effects: [], system: { type: { value: "simpleR" }, properties: new Set(), prof: { multiplier: 1 } } };
ok(buildLessons({ subject: { item: bow, actor: cyr } }, { parts: ["@mod", "@prof"], data: { mod: 2, prof: 2 }, options: { ability: "dex" } }, "attack").c.ab === "ranged", "ranged weapon reason");

// 1.5.1: an effect that is turned off is named as not applied (Rage that ran out)
const rageOff = { name: "Rage", disabled: true, active: false, isSuppressed: false, duration: {}, statuses: new Set(), flags: {}, changes: [{ key: "system.bonuses.mwak.damage", value: "+@scale.barbarian.rage-damage" }] };
const barb = { documentName: "Actor", name: "Test Barbarian", uuid: "Actor.barb", items: [], appliedEffects: [], effects: [rageOff], allApplicableEffects: function* () { yield rageOff; },
  system: { abilities: { str: { mod: 4 } }, attributes: { prof: 2 } } };
const hal = { name: "Halberd", type: "weapon", effects: [], system: { type: { value: "martialM" }, properties: new Set(), damage: {} } };
const bdmg = buildLessons({ subject: { item: hal, actor: barb, getActionType: () => "mwak" } }, { parts: ["1d10", "@mod"], data: { mod: 4, scale: { barbarian: { "rage-damage": 2 } } }, options: { ability: "str" } }, "damage");
eq(bdmg.off, [{ n: "Rage", why: "off", b: 2 }], "Rage turned off is listed as not applied");

// 1.5.1: no-proficiency row names only the save rolled
const svp = buildLessons({ subject: mara, ability: "int" }, { parts: ["@mod"], data: { mod: 3 }, options: {} }, "save");
eq(svp.i.find(i => /^prof\.none/.test(i[0])), ["prof.none.save", 0, "not proficient in Intelligence saving throws", "l"], "save no-proficiency wording");

// 1.9.0: the dnd5e Dexterity tiebreaker on initiative is named, not "Not from a Player's Handbook rule"
{
  const getSetting = game.settings.get;
  game.settings.get = (ns, key) => (ns === "dnd5e" && key === "initiativeDexTiebreaker") ? true : getSetting(ns, key);
  const quick = { documentName: "Actor", name: "Test Goblin", uuid: "Actor.tg", items: [], appliedEffects: [], effects: [],
    system: { abilities: { dex: { value: 14, mod: 2 } }, attributes: { prof: 2, init: { ability: "dex", prof: {} } } } };
  const ini = buildLessons({ subject: quick, hookNames: ["initiative"] }, { parts: ["@mod", "0.14"], data: { mod: 2 }, options: {} }, "initiative");
  game.settings.get = getSetting;
  eq(ini.i.some(i => i[0] === "tiebreaker" && i[1] === 0.14), true, "initiative tiebreaker named");
}


// 1.10.0: True Strike reminder
{
  const { cfg } = await import("../scripts/settings.mjs");
  const strings = JSON.parse(fs.readFileSync(new URL("../lang/en.json", import.meta.url))).ROLLLESSONS;
  const format = game.i18n.format;
  game.i18n.format = (k, d = {}) => k.split(".").slice(1).reduce((o, p) => o?.[p], strings).replace(/\{(\w+)\}/g, (_, n) => d[n]);

  const spell = { documentName: "Item", type: "spell", name: "True Strike", uuid: "Actor.tc.Item.ts", system: { identifier: "true-strike", availableAbilities: new Set(["cha"]) } };
  const enchantAct = { documentName: "Activity", uuid: "Actor.tc.Item.ts.Activity.en", item: spell };
  uuids.set(spell.uuid, spell);
  // The ranged enchantment is named "Ranged Weapon" and changes no ability: only its origin identifies it.
  const ranged = { name: "Ranged Weapon", type: "enchantment", disabled: false, active: true, system: { origin: { activity: enchantAct.uuid } }, changes: [], duration: {} };
  const extraAttack = { type: "feat", name: "Extra Attack", system: { identifier: "extra-attack" } };

  const build = ({ level = 5, cha = 3, dex = 2, items = [spell], effects = [], ability = "dex", activity = {}, type = "weapon", prof = 1, price = [50, "gp"], weaponType = "simpleR", spellMod = "cha" } = {}) => {
    const actor = { documentName: "Actor", name: "Test Caster", uuid: "Actor.tc", items, appliedEffects: [], effects: [],
      system: { abilities: { dex: { mod: dex }, cha: { mod: cha }, wis: { mod: 5 } }, attributes: { prof: 3, spellcasting: spellMod }, details: { level } } };
    const weapon = { name: "Light Crossbow", type, effects, system: { type: { value: weaponType }, properties: new Set(), prof: { multiplier: 1 }, proficiencyMultiplier: prof, price: { value: price[0], denomination: price[1] } } };
    const subject = { item: weapon, actor, attack: { ability: "", type: { classification: "weapon" }, ...activity } };
    const mod = actor.system.abilities[ability].mod;
    return buildLessons({ subject }, { parts: ["@mod", "@prof"], data: { mod, prof: 3 }, options: { ability } }, "attack");
  };
  const roll = (total, natural = 8) => ({ total, dice: [{ total: natural }] });
  const fixA = "How to fix: next time, cast True Strike, pick this weapon, then roll the weapon's Spellcasting Attack.";

  // Case A
  const a = trueStrikeLesson(build(), roll(13), []);
  eq(a, { title: "True Strike.", text: "You know True Strike. Cast it instead of attacking, and this attack uses Charisma (+3) instead of Dexterity (+2) and deals 1d6 extra Radiant damage. True Strike takes your action and makes one attack.", hit: [], extra: null, fix: fixA }, "Case A text");
  eq(trueStrikeLesson(build({ level: 4 }), roll(13)).text, "You know True Strike. Cast it instead of attacking, and this attack uses Charisma (+3) instead of Dexterity (+2). True Strike takes your action and makes one attack.", "no Radiant dice below level 5");
  eq(trueStrikeLesson(build({ level: 11, cha: 2 }), roll(13)).text, "You know True Strike. Cast it instead of attacking, and this attack deals 2d6 extra Radiant damage. True Strike takes your action and makes one attack.", "only the dice help");

  // Only when it helps
  eq(build({ level: 4, cha: 2 }).ts, undefined, "same modifier and no dice: no row");
  eq(build({ level: 4, cha: 1 }).ts, undefined, "lower modifier and no dice: no row");
  eq(build({ items: [] }).ts, undefined, "does not know True Strike");
  eq(build({ activity: { ability: "spellcasting" } }).ts, undefined, "Spellcasting Attack: no row");
  eq(build({ ability: "cha" }).ts, undefined, "already uses the spellcasting ability");
  eq(build({ type: "feat" }).ts, undefined, "not a weapon item");
  eq(build({ activity: { type: { classification: "unarmed" } } }).ts, undefined, "not a weapon attack");

  // Extra Attack
  eq(trueStrikeLesson(build({ items: [spell, extraAttack] }), roll(13)).extra, "Your Attack action gives you more than one attack. True Strike gives one.", "Extra Attack line");
  for (const id of ["two-extra-attacks", "three-extra-attacks"]) eq(build({ items: [spell, { type: "feat", system: { identifier: id } }] }).ts.x, true, id);

  // Would have hit
  eq(trueStrikeLesson(build(), roll(13), [{ ac: 14 }]).hit, ["With True Strike this roll would have been 14, a hit against AC 14."], "would have hit");
  eq(trueStrikeLesson(build(), roll(13), [{ ac: 15 }]).hit, [], "still a miss");
  eq(trueStrikeLesson(build(), roll(13), [{ ac: 13 }]).hit, [], "already a hit");
  eq(trueStrikeLesson(build(), roll(6, 1), [{ ac: 7 }]).hit, [], "natural 1");
  eq(trueStrikeLesson(build(), roll(13), [{ ac: undefined }]).hit, [], "unknown AC");

  // Case B
  const lb = build({ effects: [ranged] });
  eq(trueStrikeLesson(lb, roll(13), [{ ac: 14 }]), { title: "True Strike not used.", text: "True Strike is on this weapon, but this roll used its normal Attack, so it used Dexterity (+2), not Charisma (+3).", hit: [], extra: null, fix: "How to fix: roll the weapon's Spellcasting Attack instead. True Strike's attack is made as part of casting it, so cast it and roll the Spellcasting Attack in the same action." }, "Case B text");
  eq(build({ effects: [ranged], cha: 2 }).ts, undefined, "Case B with equal modifiers: no row");
  eq(build({ effects: [ranged], items: [] }).ts?.k, "B", "Case B comes from the weapon");
  eq(build({ effects: [{ ...ranged, active: false }] }).ts?.k, "A", "ended enchantment is ignored");
  eq(build({ effects: [{ ...ranged, system: { origin: { activity: "Actor.x.Item.y" } } }] }).ts?.k, "A", "another enchantment is ignored");

  // 1.11.0: the weapon must be proficient and worth 1 CP or more
  const kind = o => build(o).ts?.k ?? null;
  eq(kind({ prof: 0 }), null, "not proficient: no Case A");
  eq(kind({ price: [5, "cp"] }), "A", "5 cp passes");
  eq(kind({ price: [1, "sp"] }), "A", "1 sp passes");
  eq(kind({ price: [1, "cp"] }), "A", "exactly 1 cp passes");
  eq(kind({ price: [0, "gp"], weaponType: "martialM" }), "A", "longsword with no price set passes");
  eq(kind({ price: [0.5, "cp"] }), null, "0.5 cp fails");
  eq(kind({ price: [0, "gp"], weaponType: "improv" }), null, "improvised at 0 fails");
  eq(kind({ price: [5, "gp"], weaponType: "natural" }), null, "natural weapon fails");
  eq(kind({ price: [0.5, "zz"] }), "A", "unknown currency passes");

  // Case C
  const textC = "True Strike needs a weapon you are proficient with and that is worth at least 1 CP.";
  const fixC = "How to fix: next time, cast True Strike with a weapon you are proficient with and that is worth at least 1 CP.";
  const np = "You are not proficient with this weapon.", cheap = "This weapon is worth less than 1 CP.";
  const c = o => trueStrikeLesson(build({ effects: [ranged], ...o }), roll(13), [{ ac: 14 }]);
  eq(c({ prof: 0 }), { title: "True Strike cannot use this weapon.", text: `${textC} ${np}`, hit: [], extra: null, fix: fixC }, "Case C: not proficient");
  eq(c({ price: [0.5, "cp"] }).text, `${textC} ${cheap}`, "Case C: price");
  eq(c({ prof: 0, price: [0.5, "cp"] }).text, `${textC} ${np} ${cheap}`, "Case C: both");
  eq(kind({ effects: [ranged], prof: 0, activity: { ability: "spellcasting" }, ability: "cha" }), "C", "Case C on the Spellcasting Attack");
  eq(kind({ effects: [ranged], prof: 0, cha: 2 }), "C", "Case C with equal modifiers, replaces Case B");

  // Thirsting Blade and the pact weapon
  const feat = id => ({ type: "feat", system: { identifier: id } });
  const pactItem = { documentName: "Item", uuid: "Actor.tc.Item.pb", system: { identifier: "pact-of-the-blade" } };
  uuids.set(pactItem.uuid, pactItem);
  const pact = { name: "Pact Weapon", type: "enchantment", disabled: false, active: true, system: { origin: { activity: `${pactItem.uuid}.Activity.forge` } }, duration: {} };
  const extraLine = "Your Attack action gives you more than one attack. True Strike gives one.";
  const items = [spell, feat("thirsting-blade")];
  eq(trueStrikeLesson(build({ items, effects: [pact] }), roll(13)).extra, extraLine, "Thirsting Blade on the pact weapon");
  eq(trueStrikeLesson(build({ items }), roll(13)).extra, null, "Thirsting Blade on another weapon");
  eq(trueStrikeLesson(build({ items, effects: [{ ...pact, disabled: true }] }), roll(13)).extra, null, "bond turned off");
  eq(build({ items: [spell, feat("devouring-blade")], effects: [pact] }).ts.x, true, "Devouring Blade on the pact weapon");
  eq(build({ items: [spell, extraAttack] }).ts.x, true, "real Extra Attack on any weapon");

  // Pact weapon baseline: spellcasting modifier, so Radiant only and no "would have hit"
  const same = trueStrikeLesson(build({ effects: [pact] }), roll(13), [{ ac: 14 }]);
  eq(same.text, "You know True Strike. Cast it instead of attacking, and this attack deals 1d6 extra Radiant damage. True Strike takes your action and makes one attack.", "pact weapon: Radiant only");
  eq(same.hit, [], "pact weapon: no would have hit");
  eq(build({ effects: [pact], level: 4 }).ts, undefined, "pact weapon, nothing to gain: no row");
  const chaSpell = { ...spell, system: { identifier: "true-strike", availableAbilities: { first: () => "cha" } } };
  eq(build({ effects: [pact], spellMod: "dex", items: [chaSpell] }).ts?.s, true, "True Strike beats the pact weapon's own ability");

  // Setting
  cfg.trueStrikeNote = false;
  eq(trueStrikeLesson(build({ effects: [ranged], prof: 0 }), roll(13)), null, "setting off: no Case C");
  eq(trueStrikeLesson(build(), roll(13), [{ ac: 14 }]), null, "setting off: no Case A");
  eq(trueStrikeLesson(lb, roll(13)), null, "setting off: no Case B");
  cfg.trueStrikeNote = true;
  game.i18n.format = format;
}


test(`roll-lessons logic checks (${pass + failures.length})`, () => {
  assert.deepEqual(failures, []);
});

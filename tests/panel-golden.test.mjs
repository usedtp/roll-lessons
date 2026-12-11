// RL-6: the panel split must not change one word a player or GM reads. Renders a fixed set of rolls with the
// real lang file and compares to tests/fixtures/panel-golden.txt. Regenerate only for an intended text change:
// GOLDEN_WRITE=1 npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { setup } from "./helpers/env.mjs";
import { installDom, lines } from "./helpers/dom.mjs";

const env = setup({ me: "p1", settings: { "dnd5e.attackRollVisibility": "all", "dnd5e.challengeVisibility": "all" } });
installDom();
const { RuleBook } = await import("../scripts/rules.mjs");
const { buildBody } = await import("../scripts/render.mjs");
const { cfg } = await import("../scripts/settings.mjs");
await RuleBook.load();
const lang = JSON.parse(fs.readFileSync(new URL("../lang/en.json", import.meta.url), "utf8")).ROLLLESSONS;
const look = k => k.split(".").slice(1).reduce((o, p) => o?.[p], lang) ?? k;
game.i18n.localize = look;
game.i18n.format = (k, d = {}) => look(k).replace(/\{(\w+)\}/g, (_, n) => d[n]);
CONFIG.DND5E = { abilities: { str: { label: "Strength" }, wis: { label: "Wisdom" }, int: { label: "Intelligence" } }, damageTypes: { fire: { label: "Fire" } } };

const foe = env.actor({ name: "Ogre", system: { attributes: { ac: { value: 15 } }, traits: { dr: { value: ["fire"] }, di: { value: [] }, dv: { value: [] } } } });
const imp = env.actor({ name: "Imp", system: { attributes: { ac: { value: 13 } }, traits: { dr: { value: [] }, di: { value: ["fire"] }, dv: { value: [] } } } });
const hero = env.actor({ name: "Hero", owners: ["p1"], system: { attributes: { ac: { value: 18 } } } });
env.item(hero, { name: "Weapon Mastery", type: "feat" });
const wizard = env.actor({ name: "Mage", system: { abilities: { int: { mod: 4 } }, attributes: { prof: 3, spellcasting: "int" } } });
const spell = env.item(wizard, { name: "Burning Hands", type: "spell", system: { ability: "int", description: { value: "<p>Each creature makes a @UUID[Compendium.x.y.Item.z]{Dexterity} saving throw. A creature takes [[/r 3d6]]{3d6} Fire damage on a failed save or half as much damage on a successful one.</p><p>Flammable objects ignite.</p>" } } });
const act = { uuid: `${spell.uuid}.Activity.a1`, actor: wizard, item: spell, name: "Cast", save: { ability: { first: () => "dex" }, dc: { calculation: "spellcasting" } } };
env.uuids.set(act.uuid, act);
const sword = env.item(hero, { name: "Longsword", type: "weapon" });
const swing = { uuid: `${sword.uuid}.Activity.a2`, actor: hero, item: sword, name: "Attack" };
env.uuids.set(swing.uuid, swing);

const d20 = (n, extra = {}) => ({ total: n, faces: 20, number: 1, results: [{ result: n, active: true }], ...extra });
const tgt = a => ({ name: a.name, actor: a.uuid, ac: 99 });
const msg = o => ({ id: "m1", author: game.users.get(o.author ?? "p1"), speaker: { alias: o.alias ?? "Hero" }, shouldDisplayChallenge: o.show, system: { targets: o.targets ?? [], activity: o.activity ? { uuid: o.activity } : undefined, mastery: o.mastery } });
const L = (k, i = [], c = {}, more = {}) => ({ v: 2, k, i, c, ...more });

const cases = {
  "attack hit with modifiers": [{ total: 19, dice: [d20(12)], options: {} }, L("attack", [["mod.attack", 4, "Strength"], ["prof", 3]], { a: "str", m: 4, ab: "str" }), msg({ targets: [tgt(foe)], activity: swing.uuid, mastery: "sap" })],
  "attack miss, advantage": [{ total: 10, dice: [{ total: 7, faces: 20, number: 2, results: [{ result: 7, active: true }, { result: 3, active: false, discarded: true }] }], options: { advantageMode: 1 } }, L("attack", [["mod.attack", 3]], {}, { r: { a: ["Hidden"] } }), msg({ targets: [tgt(foe), tgt(hero)] })],
  "attack crit 20": [{ total: 25, isCritical: true, dice: [d20(20)], options: {} }, L("attack", [["mod.attack", 5]]), msg({ targets: [tgt(foe)] })],
  "attack crit 19": [{ total: 24, isCritical: true, dice: [d20(19)], options: { criticalSuccess: 19 } }, L("attack", [["mod.attack", 5]]), msg({ targets: [tgt(foe)] })],
  "attack fumble": [{ total: 6, isFumble: true, dice: [d20(1)], options: {} }, L("attack", [["mod.attack", 5]]), msg({ targets: [tgt(foe)] })],
  "attack no target": [{ total: 14, dice: [d20(10)], options: {} }, L("attack", [["mod.attack", 4]]), msg({})],
  "damage resisted and immune": [{ total: 11, dice: [{ total: 9, faces: 6, number: 2, results: [{ result: 4, active: true }, { result: 5, active: true }] }], options: { type: "fire" } }, L("damage", [["dice.base", "2d6"], ["mod.damage", 2]]), msg({ targets: [tgt(foe), tgt(imp)] })],
  "save with activity": [{ total: 12, dice: [d20(10)], options: { target: 15 } }, L("save", [["mod.save", 2]], { a: "dex" }), msg({ activity: act.uuid, alias: "Hero" })],
  "save success with activity": [{ total: 17, dice: [d20(15)], options: { target: 15 } }, L("save", [["mod.save", 2]], { a: "dex" }), msg({ activity: act.uuid })],
  "check against activity": [{ total: 17, dice: [d20(15)], options: { target: 15 } }, L("check", [["mod.check", 2]]), msg({ activity: act.uuid })],
  "check plain DC": [{ total: 9, dice: [d20(7)], options: { target: 12 } }, L("check", [["mod.check", 2]]), msg({ author: "p2" })],
  "save hidden": [{ total: 12, dice: [d20(10)], options: { target: 15 } }, L("save", [], { a: "dex" }), msg({ activity: act.uuid, author: "gm", show: false })],
  "mastery without feature": [{ total: 16, dice: [d20(12)], options: {} }, L("attack", [["mod.attack", 4]]), { ...msg({ targets: [tgt(foe)], mastery: "topple" }), system: { targets: [tgt(foe)], mastery: "topple", activity: { uuid: act.uuid } } }],
  "effect rows and off effects": [{ total: 15, dice: [d20(10), { total: 3, faces: 4, number: 1, results: [{ result: 3, active: true }] }], options: {} }, L("attack", [["mod.attack", 2], ["effect", "1d4", "Bless", null, [{ n: "Bless", s: "You add 1d4.", d: "1 minute", w: ["once"] }]]], {}, { off: [{ n: "Rage", why: "disabled", b: 2 }] }), msg({ targets: [tgt(foe)] })]
};

function render() {
  const out = [];
  for (const detail of ["beginner", "advanced"]) {
    cfg.detail = detail;
    for (const user of ["p1", "gm"]) {
      env.setUser(user);
      for (const [name, [roll, l, m]] of Object.entries(cases)) {
        let text;
        try { text = lines(buildBody(roll, l, m)).join("\n"); } catch (err) { text = `THREW ${err.message}`; }
        out.push(`## ${name} | ${detail} | ${user}\n${text}`);
      }
    }
  }
  return `${out.join("\n\n")}\n`;
}

test("panel text is unchanged", () => {
  const file = new URL("./fixtures/panel-golden.txt", import.meta.url);
  const now = render();
  if (process.env.GOLDEN_WRITE) fs.writeFileSync(file, now);
  const want = fs.readFileSync(file, "utf8");
  if (now === want) return;
  assert.fail(firstDiff(want, now));
});

/** The first lines that differ, with the case heading above them, so a mismatch prints a few lines, not the file. */
export function firstDiff(want, got, max = 5) {
  const a = want.split("\n"), b = got.split("\n");
  const i = a.findIndex((line, n) => line !== b[n]);
  const at = i < 0 ? a.length : i;
  const head = [...a.slice(0, at + 1)].reverse().find(l => l.startsWith("## ")) ?? "(top)";
  const show = (xs, sign) => xs.slice(at, at + max).map(l => `${sign} ${l}`).join("\n");
  return `Panel text changed at line ${at + 1}, in ${head}\n${show(a, "-")}\n${show(b, "+")}\n` +
    "Intended wording change? GOLDEN_WRITE=1 npm test, then read the diff.";
}

test("a golden mismatch names the case and shows only the first differing lines", () => {
  const want = "## a\nx\ny\n## b\none\ntwo\nthree";
  const msg = firstDiff(want, want.replace("one", "ONE"), 2);
  assert.match(msg, /line 5, in ## b/);
  assert.match(msg, /- one\n- two\n\+ ONE\n\+ two/);
  assert.doesNotMatch(msg, /[-+] x|three/);
});

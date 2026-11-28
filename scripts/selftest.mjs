import { RuleBook } from "./rules.mjs";

/*
 * Live self-test, run by usedtp Logger in the GM's browser once per module version.
 * Uses a test goblin (CR 1, Proficiency Bonus +2, Strength 16) made for the run. Rolls are made with
 * create: false, so nothing is posted to chat. Each roll is rendered to check the panel.
 */

const D = { configure: false };
const M = { create: false };

/** Render rolls as a chat card would and read every Roll Lessons panel on it. */
async function panels(rolls, actor, { type = "base", visible = true } = {}) {
  rolls = [].concat(rolls ?? []);
  const msg = new ChatMessage.implementation({ speaker: ChatMessage.getSpeaker({ actor }), rolls, type });
  if (!visible) Object.defineProperty(msg, "isContentVisible", { get: () => false });
  const html = await msg.renderHTML();
  return [...html.querySelectorAll(".roll-lessons")].map((p, i) => {
    p.open = true;
    p.dispatchEvent(new Event("toggle"));
    const rows = [...p.querySelectorAll(".rl-row")].map(r => ({
      v: r.querySelector(".rl-value")?.textContent.trim() ?? "",
      label: r.querySelector(".rl-label")?.textContent.trim() ?? "",
      unknown: r.classList.contains("rl-unknown")
    }));
    const notes = [...p.querySelectorAll(".rl-note")].map(n => n.textContent.replace(/\s+/g, " ").trim());
    return { roll: msg.rolls[i], rows, notes, total: Number(p.querySelector(".rl-total .rl-value")?.textContent) };
  });
}

/** Checks every panel must pass: totals add up and every row is explained. */
function standard(t, p) {
  t.equal(p.total, p.roll.total, "panel total matches the roll");
  const sum = p.rows.reduce((a, r) => a + (Number(r.v.replace("+", "")) || 0), 0);
  t.equal(sum, p.roll.total, "rows add up to the roll total");
  const bad = p.rows.filter(r => r.unknown || /Source not found|Unnamed effect|Not identified|Not from a Player's Handbook rule|Added after the roll/.test(r.label));
  t.equal(bad.map(r => r.label).join(", "), "", "no unexplained rows");
}

export async function suite(t) {
  if (!game.settings.get("roll-lessons", "enabled")) return t.skip("Roll Lessons is turned off in this world");
  if (!game.packs.get("dnd5e.equipment24")) return t.skip("dnd5e.equipment24 compendium not found");
  t.fixDice(0.53);
  const goblin = await t.actor({
    name: "Test Goblin", type: "npc",
    system: {
      abilities: { str: { value: 16 }, dex: { value: 14 } },
      details: { cr: 1 },
      skills: { ath: { value: 1 } },
      attributes: { hp: { value: 10, max: 10 } }
    },
    prototypeToken: { actorLink: true }
  });
  const [sword] = await t.items(goblin, "dnd5e.equipment24", ["Longsword"]);
  await sword.update({ "system.proficient": 1 });
  const attack = () => sword.system.activities.find(a => a.type === "attack");

  await t.step("rule text loads", async () => {
    await RuleBook.ready;
    t.equal(RuleBook.status.state, "ok", `rule text state (${RuleBook.status.error ?? "no error"})`);
    t.ok(RuleBook.status.count > 0, "rules loaded");
  });

  await t.step("Strength check shows the ability modifier", async () => {
    const [p] = await panels(await goblin.rollAbilityCheck({ ability: "str" }, D, M), goblin);
    t.ok(p, "panel on the check");
    standard(t, p);
    t.ok(p.rows.some(r => r.v === "+3" && /Strength/i.test(r.label)), "Strength +3 row");
  });

  await t.step("proficient skill has a Proficiency row", async () => {
    const [p] = await panels(await goblin.rollSkill({ skill: "ath" }, D, M), goblin);
    t.ok(p, "panel on the skill");
    standard(t, p);
    t.ok(p.rows.some(r => r.v === "+2" && /Proficiency/.test(r.label)), "Proficiency +2 row");
  });

  await t.step("skill without proficiency has no Proficiency row", async () => {
    const [p] = await panels(await goblin.rollSkill({ skill: "ste" }, D, M), goblin);
    t.ok(p, "panel on the skill");
    standard(t, p);
    t.ok(!p.rows.some(r => /^Proficiency/.test(r.label)), "no Proficiency row");
  });

  await t.step("forced Disadvantage with no source says so", async () => {
    const [p] = await panels(await goblin.rollAbilityCheck({ ability: "dex", disadvantage: true }, D, M), goblin);
    t.ok(p, "panel on the check");
    standard(t, p);
    t.ok(p.notes.some(n => /did not report a reason/.test(n)), "no-reason note");
  });

  await t.step("weapon attack and damage are fully explained", async () => {
    t.ok(attack(), "Longsword has an attack");
    const [a] = await panels(await attack().rollAttack({}, D, M), goblin);
    t.ok(a, "panel on the attack");
    standard(t, a);
    const [d] = await panels(await attack().rollDamage({}, D, M), goblin, { type: "damage" });
    t.ok(d, "panel on the damage");
    standard(t, d);
  });

  await t.step("a hidden roll shows no panel", async () => {
    const shown = await panels(await goblin.rollAbilityCheck({ ability: "str" }, D, M), goblin, { visible: false });
    t.equal(shown.length, 0, "no panel");
  });
}

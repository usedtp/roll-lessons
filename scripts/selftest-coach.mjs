// Live self-test part "coach", run from selftest.mjs in the GM's browser: coaching tips and the GM's missed
// options summary on real dnd5e 2024 items and a real combat. Usage cards are built, never created, so nothing is
// posted; the test combat's record is dropped before the runner removes it, so no summary is whispered.
import { optionsOf, onUsage, turnFor, rowsFor, forget, tipText } from "./coach.mjs";
import { tipFor } from "./coach-rules.mjs";

/** A usage card as dnd5e makes it for this activity, not created. */
const usageCard = (actor, activity) => new ChatMessage.implementation({
  type: "usage", speaker: ChatMessage.getSpeaker({ actor }), system: { activity: { uuid: activity.uuid } }
});

export async function coach(t) {
  const word = await t.find2024("Item", "Healing Word");
  const sword = await t.find2024("Item", "Longsword");
  if (!word || !sword) t.notRun("no 2024 Healing Word or Longsword in dnd5e");
  const spell = word.toObject();
  spell.system.method = "spell";
  spell.system.prepared = 1;
  const hero = await t.actor({
    name: "Test Hero", type: "character", prototypeToken: { actorLink: true },
    system: { attributes: { hp: { value: 10, max: 10 } }, spells: { spell1: { value: 1, override: 1 } } }
  });
  const goblin = await t.actor({ name: "Test Goblin", type: "npc", prototypeToken: { actorLink: true }, system: { attributes: { hp: { value: 7, max: 7 } } } });
  await hero.createEmbeddedDocuments("Item", [spell, sword.toObject()]);
  const healing = hero.items.find(i => i.name === "Healing Word");
  const longsword = hero.items.find(i => i.name === "Longsword");
  const byType = (item, type) => [...item.system.activities.values()].find(a => a.activation?.type === type);

  await t.step("a prepared 2024 Bonus Action spell with a slot is a Bonus Action option", async () => {
    t.equal(byType(healing, "bonus")?.activation?.type, "bonus", "dnd5e gives Healing Word a bonus activation");
    t.ok(optionsOf(hero).includes("Healing Word"), `options: ${optionsOf(hero).join(", ") || "none"}`);
  });
  await t.step("with no spell slot left the spell is not offered", async () => {
    await hero.update({ "system.spells.spell1.value": 0 });
    t.ok(!optionsOf(hero).includes("Healing Word"), `options: ${optionsOf(hero).join(", ") || "none"}`);
    await hero.update({ "system.spells.spell1.value": 1 });
    t.ok(optionsOf(hero).includes("Healing Word"), "offered again with the slot back");
  });
  await t.step("an Incapacitated creature has no Bonus Action options", async () => {
    await hero.toggleStatusEffect("incapacitated", { active: true });
    t.equal(optionsOf(hero).length, 0, `options: ${optionsOf(hero).join(", ") || "none"}`);
    await hero.toggleStatusEffect("incapacitated", { active: false });
    t.ok(optionsOf(hero).length > 0, "options back");
  });

  await t.scene();
  const tokens = [await t.token(hero, { x: 100, y: 100 }), await t.token(goblin, { x: 300, y: 100 })];
  const combat = await t.combat(tokens);
  try {
    await t.step("the combatant's turn opens a record", async () => {
      await t.until(() => turnFor(hero), "Test Hero's turn record");
      t.ok(turnFor(hero).options.includes("Healing Word"), "options read at turn start");
    });
    await t.step("an Action usage card marks the Action, and the tip names the Bonus Action option once", async () => {
      onUsage(usageCard(hero, byType(longsword, "action")));
      const turn = turnFor(hero);
      t.ok(turn.action, "Action marked");
      const tip = tipFor(turn, { options: optionsOf(hero) });
      t.ok(/Bonus Action this turn \(Healing Word\)/.test(tipText(tip)), `tip: ${tip ? tipText(tip) : "none"}`);
      t.equal(tipFor({ ...turn, tipped: true }, { options: optionsOf(hero) }), null, "no second tip this turn");
    });
    await t.step("the GM summary lists the turn where the Bonus Action went unused", async () => {
      await combat.nextTurn();
      await t.until(() => !turnFor(hero), "Test Hero's turn closed");
      const row = rowsFor(combat.id).find(r => r.name === tokens[0].name);
      t.ok(row?.missed === 1 && row.options.includes("Healing Word"), `rows: ${JSON.stringify(rowsFor(combat.id))}`);
    });
    await t.step("a Bonus Action usage card marks the Bonus Action used, so nothing is missed", async () => {
      await combat.nextTurn();
      await t.until(() => turnFor(hero), "Test Hero's next turn");
      onUsage(usageCard(hero, byType(healing, "bonus")));
      t.ok(turnFor(hero).bonus, "Bonus Action marked");
      t.equal(tipFor(turnFor(hero), { options: optionsOf(hero) }), null, "no tip: no Action used yet");
    });
  } finally {
    forget(combat.id);
  }
}

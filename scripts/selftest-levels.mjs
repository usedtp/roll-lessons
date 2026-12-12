// Live self-test part "levels", run from selftest.mjs in the GM's browser: dice that dnd5e scales by level.
// A level 11 caster's Fire Bolt (2024: 3d10 at level 11) and Burning Hands (3d6, +1d6 per slot level above 1).

const D = { configure: false };
const M = { create: false };

/** The first dice row of the damage panel: { label, text } or null. */
async function diceRow(panels, rolls, actor) {
  const [p] = await panels(rolls, actor, { type: "damage" });
  return p?.rows.find(r => /\d+d\d+/.test(r.label)) ?? null;
}

export async function levels(t, panels) {
  const caster = await t.actor({
    name: "Test Caster", type: "character",
    system: { abilities: { int: { value: 16 } }, attributes: { spellcasting: "int", hp: { value: 60, max: 60 } } },
    prototypeToken: { actorLink: true }
  });
  const [wizard] = await t.items(caster, "dnd5e.classes24", ["Wizard"]);
  await wizard.update({ "system.levels": 11 });
  const spells = await t.items(caster, "dnd5e.spells24", ["Fire Bolt", "Burning Hands"]);
  const bolt = spells.find(i => i.name === "Fire Bolt");
  const hands = spells.find(i => i.name === "Burning Hands");

  await t.step("a level 11 caster's cantrip names Cantrip Upgrade and the spell's own dice", async () => {
    t.equal(caster.system.details.level, 11, "character level 11");
    const act = bolt.system.activities.find(a => a.damage?.parts?.length);
    const row = await diceRow(panels, await act.rollDamage({}, D, M), caster);
    t.ok(/Cantrip Upgrade: 3d10/.test(row?.label ?? ""), `Fire Bolt rolls 3d10 (${row?.label ?? "none"})`);
    t.ok(/The spell lists 1d10\. At level 11/.test(row?.text ?? ""), `own dice and level (${row?.text ?? "none"})`);
  });

  await t.step("a spell cast with a level 3 slot names the slot; at its own level it does not", async () => {
    const damage = item => item.system.activities.find(a => a.damage?.parts?.length);
    const up = await diceRow(panels, await damage(hands.scaledClone(2)).rollDamage({}, D, M), caster);
    t.ok(/higher-level slot: 5d6/.test(up?.label ?? ""), `Burning Hands at slot 3 rolls 5d6 (${up?.label ?? "none"})`);
    t.ok(/level 3 spell slot, above its own level 1\. The spell lists 3d6/.test(up?.text ?? ""), `slot and own dice (${up?.text ?? "none"})`);
    const own = await diceRow(panels, await damage(hands).rollDamage({}, D, M), caster);
    t.ok(/damage dice: 3d6/.test(own?.label ?? "") && !/higher-level/.test(own?.label ?? ""), `own slot rolls 3d6 as listed (${own?.label ?? "none"})`);
  });
}

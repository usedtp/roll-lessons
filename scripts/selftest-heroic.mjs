// Live self-test part "heroic", run from selftest.mjs in the GM's browser: the Heroic Inspiration reminder on a
// real dnd5e save card. Rolls are made with create: false, so nothing is posted to chat.

const D = { configure: false };
const M = { create: false };

/** Render rolls as a chat card would and return the Heroic Inspiration reminder text ("" when none). */
async function heroicText(rolls, actor) {
  const msg = new ChatMessage.implementation({ speaker: ChatMessage.getSpeaker({ actor }), rolls: [].concat(rolls ?? []), type: "base" });
  const html = await msg.renderHTML();
  return html.querySelector(".rl-heroic")?.textContent.replace(/\s+/g, " ").trim() ?? "";
}

/** Heroic Inspiration reminder: a character with it, a fixed d20 of 11, saves against DC 20 and DC 5. */
export async function heroic(t) {
  const hero = await t.actor({
    name: "Test Hero", type: "character",
    system: { abilities: { dex: { value: 10 } }, attributes: { inspiration: true, hp: { value: 10, max: 10 } } },
    prototypeToken: { actorLink: true }
  });
  await t.step("a failed save by a character with Heroic Inspiration shows the reminder", async () => {
    t.equal(hero.system.attributes.inspiration, true, "dnd5e keeps Heroic Inspiration at system.attributes.inspiration");
    const text = await heroicText(await hero.rollSavingThrow({ ability: "dex", target: 20 }, D, M), hero);
    t.ok(/reroll this d20/.test(text), `reminder shown (${text || "none"})`);
    t.ok(/roll a d20 and add 0/.test(text), `modifier in the how-to (${text || "none"})`);
  });
  await t.step("a successful save shows no reminder", async () => {
    t.equal(await heroicText(await hero.rollSavingThrow({ ability: "dex", target: 5 }, D, M), hero), "", "no reminder");
  });
  await t.step("without Heroic Inspiration there is no reminder", async () => {
    await hero.update({ "system.attributes.inspiration": false });
    t.equal(await heroicText(await hero.rollSavingThrow({ ability: "dex", target: 20 }, D, M), hero), "", "no reminder");
  });
}

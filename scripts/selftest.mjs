import { RuleBook } from "./rules.mjs";
import { MODULE_ID, cfg, registerSettings, refreshSettings } from "./settings.mjs";
import { ownListeners, startDryRun } from "./copy.mjs";
import { registerAll, makeApi } from "./wire.mjs";
import { heroic } from "./selftest-heroic.mjs";
import { typed } from "./selftest-typed.mjs";
import { levels } from "./selftest-levels.mjs";
import { coach } from "./selftest-coach.mjs";

/*
 * Live self-test, run by usedtp Logger in the GM's browser once per module version.
 * Uses a test goblin (CR 1, Proficiency Bonus +2, Strength 16) and a test caster (Intelligence 16)
 * made for the run. Rolls are made with create: false, so nothing is posted to chat.
 * Each roll is rendered to check the panel.
 */

const D = { configure: false };
const M = { create: false };

/** Run fn with some Roll Lessons settings changed in this browser only, then put them back. */
async function withCfg(values, fn) {
  const before = Object.fromEntries(Object.keys(values).map(k => [k, cfg[k]]));
  Object.assign(cfg, values);
  try { return await fn(); } finally { Object.assign(cfg, before); }
}

/** Render rolls as a chat card would and read every Roll Lessons panel on it. */
async function panels(rolls, actor, { type = "base", visible = true } = {}) {
  rolls = [].concat(rolls ?? []);
  const msg = new ChatMessage.implementation({ speaker: ChatMessage.getSpeaker({ actor }), rolls, type });
  if (!visible) Object.defineProperty(msg, "isContentVisible", { get: () => false });
  const html = await msg.renderHTML();
  const found = [...html.querySelectorAll(".roll-lessons")];
  // The body is built after the rule text is ready, so wait for it; with "Open breakdowns by default" off
  // the rows were read before they existed.
  for (const p of found) { p.open = true; await p._rlFill?.(); }
  return found.map((p, i) => {
    const rows = [...p.querySelectorAll(".rl-row")].map(r => ({
      v: r.querySelector(".rl-value")?.textContent.trim() ?? "",
      label: r.querySelector(".rl-label")?.textContent.trim() ?? "",
      text: r.querySelector(".rl-text")?.textContent.trim() ?? "",
      unknown: r.classList.contains("rl-unknown")
    }));
    const strike = p.querySelector(".rl-truestrike")?.textContent.replace(/\s+/g, " ").trim() ?? "";
    const notes = [...p.querySelectorAll(".rl-note")].map(n => n.textContent.replace(/\s+/g, " ").trim());
    const total = Number(p.querySelector(".rl-total .rl-value")?.textContent);
    return { roll: msg.rolls[i], rows, notes, strike, total, textCount: p.querySelectorAll(".rl-text").length };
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

/** True Strike reminder: a level 5 caster with a Light Crossbow, before and after the cantrip. */
async function trueStrike(t, goblinAttack, goblin) {
  const caster = await t.actor({
    name: "Test Caster", type: "npc",
    system: {
      abilities: { cha: { value: 16 }, dex: { value: 14 } },
      attributes: { spellcasting: "cha", hp: { value: 30, max: 30 } },
      details: { cr: 1 }
    },
    prototypeToken: { actorLink: true }
  });
  const [sorcerer] = await t.items(caster, "dnd5e.classes24", ["Sorcerer"]);
  await sorcerer.update({ "system.levels": 5 });
  const [bow] = await t.items(caster, "dnd5e.equipment24", ["Light Crossbow"]);
  await bow.update({ "system.proficient": 1 });
  const [spell] = await t.items(caster, "dnd5e.spells24", ["True Strike"]);
  const weapon = () => caster.items.get(bow.id);
  const attacks = () => weapon().system.activities.filter(a => a.type === "attack");
  const normal = () => attacks().find(a => a.attack.ability !== "spellcasting");
  const spellAttack = () => attacks().find(a => a.attack.ability === "spellcasting");
  const shot = async activity => {
    const [p] = await panels(await activity.rollAttack({}, D, M), caster);
    t.ok(p, "panel on the attack");
    standard(t, p);
    return p;
  };

  await withCfg({ trueStrikeNote: true, detail: "beginner" }, async () => {
    await t.step("a crossbow attack without True Strike gets the reminder", async () => {
      const p = await shot(normal());
      t.ok(/Charisma \(\+3\) instead of Dexterity \(\+2\)/.test(p.strike), `abilities named (${p.strike})`);
      t.ok(/1d6 extra Radiant/.test(p.strike), `Radiant dice named (${p.strike})`);
    });

    await t.step("with the setting off there is no True Strike row", async () => {
      await withCfg({ trueStrikeNote: false }, async () => t.equal((await shot(normal())).strike, "", "no row"));
    });

    await t.step("a creature without True Strike gets no reminder", async () => {
      const [p] = await panels(await goblinAttack().rollAttack({}, D, M), goblin);
      t.ok(p, "panel on the attack");
      t.equal(p.strike, "", "no row");
    });

    await t.step("the normal Attack on a True Strike weapon says it was not used", async () => {
      const cast = spell.system.activities.find(a => a.type === "enchant");
      t.ok(cast, "True Strike has an enchant activity");
      const profile = cast.effects.find(e => spell.effects.get(e._id)?.name === "Ranged Weapon")?._id;
      t.ok(profile, "ranged enchantment profile");
      await cast.applyEnchantment(profile, weapon());
      await t.until(() => spellAttack(), "the Spellcasting Attack appears", { timeout: 10000 });
      const p = await shot(normal());
      t.ok(/True Strike not used\./.test(p.strike), `Case B (${p.strike})`);
      t.ok(/Dexterity \(\+2\), not Charisma \(\+3\)/.test(p.strike), `abilities named (${p.strike})`);
    });

    await t.step("the Spellcasting Attack gets no True Strike row", async () => {
      t.ok(spellAttack(), "weapon has a Spellcasting Attack");
      t.equal((await shot(spellAttack())).strike, "", "no row");
    });
  });
}

/** True Strike weapon check and Thirsting Blade (1.11.0). A second level 5 caster. */
async function trueStrikeWeapons(t) {
  const caster = await t.actor({
    name: "Test Caster", type: "npc",
    system: {
      abilities: { cha: { value: 16 }, dex: { value: 14 } },
      attributes: { spellcasting: "cha", hp: { value: 30, max: 30 } },
      details: { cr: 1 }
    },
    prototypeToken: { actorLink: true }
  });
  const [sorcerer] = await t.items(caster, "dnd5e.classes24", ["Sorcerer"]);
  await sorcerer.update({ "system.levels": 5 });
  const [bow] = await t.items(caster, "dnd5e.equipment24", ["Light Crossbow"]);
  const [club] = await t.items(caster, "dnd5e.equipment24", ["Club"]);
  const [sword] = await t.items(caster, "dnd5e.equipment24", ["Longsword"]);
  const [spell] = await t.items(caster, "dnd5e.spells24", ["True Strike"]);
  const item = id => caster.items.get(id);
  const attacks = id => item(id).system.activities.filter(a => a.type === "attack");
  const shot = async id => {
    const activity = attacks(id).find(a => a.attack.ability !== "spellcasting") ?? attacks(id)[0];
    const [p] = await panels(await activity.rollAttack({}, D, M), caster);
    t.ok(p, "panel on the attack");
    standard(t, p);
    return p;
  };
  const price = (value, denomination) => item(club.id).update({ "system.price.value": value, "system.price.denomination": denomination });
  const enchant = async (source, effectName, target) => {
    const act = source.system.activities.find(a => a.type === "enchant");
    t.ok(act, `${source.name} has an enchant activity`);
    const profile = (act.effects.find(e => source.effects.get(e._id)?.name === effectName) ?? act.effects[0])?._id;
    t.ok(profile, "enchantment profile");
    await act.applyEnchantment(profile, item(target));
  };

  await withCfg({ trueStrikeNote: true, detail: "beginner" }, async () => {
    await t.step("a weapon without proficiency gets no True Strike row", async () => {
      await item(bow.id).update({ "system.proficient": 0 });
      try {
        t.equal((await shot(bow.id)).strike, "", "no row");
      } finally {
        await item(bow.id).update({ "system.proficient": 1 });
      }
    });

    await t.step("a weapon worth less than 1 CP gets no True Strike row", async () => {
      await price(0.5, "cp");
      t.equal((await shot(club.id)).strike, "", "no row");
    });

    await t.step("a simple weapon with no price set still gets the reminder", async () => {
      await price(0, "gp");
      const p = await shot(club.id);
      t.ok(/True Strike\..*1d6 extra Radiant/.test(p.strike), `Case A (${p.strike})`);
    });

    await t.step("True Strike on a weapon worth less than 1 CP says it cannot use it", async () => {
      await price(0.5, "cp");
      await enchant(spell, "True Strike", club.id);
      await t.until(() => attacks(club.id).some(a => a.attack.ability === "spellcasting"), "the club gets a Spellcasting Attack", { timeout: 10000 });
      const p = await shot(club.id);
      t.ok(/True Strike cannot use this weapon\./.test(p.strike), `Case C (${p.strike})`);
      t.ok(/worth less than 1 CP\./.test(p.strike), `price named (${p.strike})`);
      t.ok(!/not proficient with this weapon/.test(p.strike), `proficiency not named (${p.strike})`);
    });

    await t.step("Thirsting Blade on the pact weapon adds the Extra Attack line", async () => {
      const [pact] = await t.items(caster, "dnd5e.classes24", ["Pact of the Blade"]);
      const [blade] = await t.items(caster, "dnd5e.classes24", ["Thirsting Blade"]);
      t.ok(pact && blade, "Pact of the Blade and Thirsting Blade added");
      await enchant(pact, "Pact Weapon", sword.id);
      await t.until(() => attacks(sword.id).some(a => a.attack.ability === "spellcasting"), "the pact weapon gets a Spellcasting Attack", { timeout: 10000 });
      const p = await shot(sword.id);
      t.ok(/True Strike\..*1d6 extra Radiant/.test(p.strike), `Case A (${p.strike})`);
      t.ok(/more than one attack/.test(p.strike), `Extra Attack line (${p.strike})`);
      t.ok(!/instead of Strength/.test(p.strike), `no ability change on the pact weapon (${p.strike})`);
    });

    await t.step("another weapon gets the reminder without the Extra Attack line", async () => {
      const p = await shot(bow.id);
      t.ok(/True Strike\..*1d6 extra Radiant/.test(p.strike), `Case A (${p.strike})`);
      t.ok(!/more than one attack/.test(p.strike), `no Extra Attack line (${p.strike})`);
    });
  });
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
      tools: { thief: { value: 1, ability: "dex" } },
      attributes: { hp: { value: 10, max: 10 } }
    },
    prototypeToken: { actorLink: true }
  });
  const [sword] = await t.items(goblin, "dnd5e.equipment24", ["Longsword"]);
  await sword.update({ "system.proficient": 1 });
  const attack = () => sword.system.activities.find(a => a.type === "attack");

  await t.feature("rules", async () => {
    await t.step("rule text loads", async () => {
      await RuleBook.ready;
      t.equal(RuleBook.status.state, "ok", `rule text state (${RuleBook.status.error ?? "no error"})`);
      t.ok(RuleBook.status.count > 0, "rules loaded");
    });
  });

  await t.feature("checks", async () => {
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

    await t.step("an effect that gives Advantage is named", async () => {
      const [effect] = await goblin.createEmbeddedDocuments("ActiveEffect", [{
        name: "Test Advantage", img: "icons/svg/aura.svg",
        changes: [{ key: "system.abilities.str.check.roll.mode", type: "add", value: 1 }]
      }]);
      try {
        const [p] = await panels(await goblin.rollAbilityCheck({ ability: "str" }, D, M), goblin);
        t.ok(p, "panel on the check");
        standard(t, p);
        t.ok(p.notes.some(n => /Advantage.*Test Advantage/.test(n)), `Advantage note names the effect (${p.notes.join(" | ")})`);
      } finally {
        await effect.delete();
      }
    });

    await t.step("tool check with proficiency", async () => {
      const [p] = await panels(await goblin.rollToolCheck({ tool: "thief" }, D, M), goblin);
      t.ok(p, "panel on the tool check");
      standard(t, p);
      t.ok(p.rows.some(r => /Proficiency/.test(r.label)), "Proficiency row");
    });

    await t.step("a hidden roll shows no panel", async () => {
      const shown = await panels(await goblin.rollAbilityCheck({ ability: "str" }, D, M), goblin, { visible: false });
      t.equal(shown.length, 0, "no panel");
    });

    await t.step("Advanced detail hides rule text", async () => {
      await withCfg({ detail: "advanced" }, async () => {
        const [p] = await panels(await goblin.rollAbilityCheck({ ability: "str" }, D, M), goblin);
        t.ok(p, "panel on the check");
        t.ok(p.textCount <= 1, `rule text lines in Advanced: ${p.textCount}`);
      });
    });
  });

  await t.feature("saves", async () => {
    await t.step("save with a target number says what it needs", async () => {
      const [p] = await panels(await goblin.rollSavingThrow({ ability: "dex", target: 13 }, D, M), goblin);
      t.ok(p, "panel on the save");
      standard(t, p);
      t.ok(p.notes.some(n => /Target number|13/.test(n)), `target note (${p.notes.join(" | ")})`);
    });

    await t.step("concentration save", async () => {
      const [p] = await panels(await goblin.rollConcentration({}, D, M), goblin);
      t.ok(p, "panel on the concentration save");
      standard(t, p);
    });

    await t.step("initiative roll", async () => {
      const roll = goblin.getInitiativeRoll();
      await roll.evaluate();
      const [p] = await panels(roll, goblin);
      t.ok(p, "panel on initiative");
      standard(t, p);
    });
  });

  await t.feature("heroic", async () => withCfg({ heroicReminder: true, detail: "beginner" }, () => heroic(t)));
  await t.feature("typed", async () => withCfg({ typedRolls: true, detail: "beginner", visibility: "all" }, () => typed(t)));
  await t.feature("coach", async () => withCfg({ enabled: true, coachTips: true, coachSummary: true, detail: "beginner" }, () => coach(t)));

  await t.feature("attacks", async () => {
    await t.step("weapon attack and damage are fully explained", async () => {
      t.ok(attack(), "Longsword has an attack");
      const [a] = await panels(await attack().rollAttack({}, D, M), goblin);
      t.ok(a, "panel on the attack");
      standard(t, a);
      const [d] = await panels(await attack().rollDamage({}, D, M), goblin, { type: "damage" });
      t.ok(d, "panel on the damage");
      standard(t, d);
    });

    await t.step("a natural 1 on an attack gets its note", async () => {
      // Foundry maps fixed dice one way or the other depending on the build: try both ends.
      let rolls;
      for (const u of [0.01, 0.99]) {
        t.fixDice(u);
        rolls = await attack().rollAttack({}, D, M);
        if (rolls?.[0]?.dice?.[0]?.total === 1) break;
      }
      t.fixDice(0.53);
      t.equal(rolls?.[0]?.dice?.[0]?.total, 1, "d20 landed on 1");
      const [p] = await panels(rolls, goblin);
      t.ok(p, "panel on the attack");
      standard(t, p);
      t.ok(p.notes.some(n => /Natural 1/.test(n)), `Natural 1 note (${p.notes.join(" | ")})`);
    });
  });

  await t.feature("spells", async () => {
    if (game.packs.get("dnd5e.spells24")) {
      const caster = await t.actor({
        name: "Test Caster", type: "npc",
        system: {
          abilities: { int: { value: 16 }, wis: { value: 14 } },
          attributes: { spellcasting: "int", hp: { value: 10, max: 10 } },
          details: { cr: 1, spellLevel: 3 }
        },
        prototypeToken: { actorLink: true }
      });
      const spells = await t.items(caster, "dnd5e.spells24", ["Magic Missile", "Healing Word"]);
      const missile = spells.find(i => i.name === "Magic Missile");
      const word = spells.find(i => i.name === "Healing Word");

      await t.step("Magic Missile says it is one dart", async () => {
        const act = missile.system.activities.find(a => a.damage?.parts?.length);
        t.ok(act, "Magic Missile has a damage activity");
        const [p] = await panels(await act.rollDamage({}, D, M), caster, { type: "damage" });
        t.ok(p, "panel on the damage");
        standard(t, p);
        t.ok(p.rows.some(r => /Fixed number in the damage formula|Bonus written into the damage line/.test(r.label)), "+1 explained");
        t.ok(p.notes.some(n => /this is one dart/.test(n)), `one-dart note (${p.notes.join(" | ")})`);
      });

      await t.step("healing is labelled as healing", async () => {
        const act = word.system.activities.find(a => a.type === "heal");
        t.ok(act, "Healing Word has a heal activity");
        const [p] = await panels(await act.rollDamage({}, D, M), caster, { type: "damage" });
        t.ok(p, "panel on the healing");
        standard(t, p);
        t.ok(p.rows.some(r => /Healing dice/.test(r.label)), "Healing dice row");
        t.ok(!p.rows.some(r => /Damage usually/.test(r.text)), "no damage wording");
      });
    }
  });

  await t.feature("levels", async () => {
    if (game.packs.get("dnd5e.spells24") && game.packs.get("dnd5e.classes24")) {
      await withCfg({ detail: "beginner" }, () => levels(t, panels));
    } else t.skip("the 2024 spell and class compendiums are not available");
  });

  await t.feature("true-strike", async () => {
    if (game.packs.get("dnd5e.spells24") && game.packs.get("dnd5e.classes24")) {
      await trueStrike(t, attack, goblin);
      await trueStrikeWeapons(t);
    }
  });

  await t.feature("hooks", async () => {
    await t.step("each roll hook has one Roll Lessons listener", async () => {
      // Counts only this copy's listeners, so a dry run's branch copy next to the installed one still sees one each.
      for (const hook of ["dnd5e.postBuildRollConfig", "dnd5e.postRollConfiguration", "dnd5e.preConfigureInitiative", "dnd5e.renderChatMessage", "updateCombat", "deleteCombat"]) {
        const mine = ownListeners.get(hook) ?? new Set();
        t.equal((Hooks.events[hook] ?? []).filter(e => mine.has(e.fn)).length, 1, `listeners on ${hook}`);
      }
    });

    await t.step("no page-wide :has() style rule", async () => {
      const found = [...document.styleSheets].some(sheet => {
        try { return [...sheet.cssRules].some(r => r.selectorText?.includes(":has(> .roll-lessons)")); } catch (err) { return false; }
      });
      t.ok(!found, "no :has(> .roll-lessons) selector");
    });
  });
}

/**
 * How usedtp Logger's shared dry run (UsedtpLogger.selfTest.dryRun) runs a branch before it is installed.
 * The branch adds any setting it has that the installed copy lacks, reads the settings, loads its own rules.json,
 * adds its hooks and becomes the copy that acts (copy.mjs), so the installed copy stands aside. Afterwards the
 * installed copy acts again; the branch's hooks stay until reload but do nothing. The world must run
 * Roll Lessons 1.15.0 or newer, or both copies add panels during the run.
 */
export async function dryRunSetup() {
  const mod = game.modules.get(MODULE_ID);
  const installedApi = mod.api;
  const stop = startDryRun();
  try {
    registerSettings(() => RuleBook.load(), { onlyMissing: true });
    refreshSettings();
    registerAll();
    mod.api = makeApi();
    await RuleBook.load();
  } catch (err) {
    stop();
    mod.api = installedApi;
    throw err;
  }
  return { suite, title: "Roll Lessons", cleanup: () => { mod.api = installedApi; stop(); } };
}

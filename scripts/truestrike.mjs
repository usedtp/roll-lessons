/*
 * True Strike reminder (2024 PHB cantrip), shown on weapon attack panels.
 * Case A: the creature knows True Strike but attacked without casting it.
 * Case B: the weapon carries True Strike, but the roll did not use the spellcasting ability.
 * Case C: the weapon carries True Strike, but the cantrip cannot use it (not proficient, or under 1 CP).
 * trueStrikeData runs when the roll is built and is stored on the roll (lessons.ts).
 * trueStrikeLesson turns it into text when the panel is drawn, because targets are known then.
 */
import { cfg } from "./settings.mjs";
import { log } from "./diag.mjs";
import { signed } from "./util.mjs";

const IDENTIFIER = "true-strike";
const EXTRA_ATTACK = new Set(["extra-attack", "two-extra-attacks", "three-extra-attacks"]);
// Extra Attack for the pact weapon only.
const PACT_EXTRA_ATTACK = new Set(["thirsting-blade", "devouring-blade"]);

const identifierOf = item => item?.system?.identifier || item?.identifier;
const label = id => CONFIG.DND5E?.abilities?.[id]?.label ?? id;

/** The item an enchantment came from: the part of its origin activity UUID before ".Activity.". */
function originItem(uuid) {
  const id = String(uuid ?? "").split(".Activity.")[0];
  if (!id) return null;
  try {
    const doc = fromUuidSync(id, { strict: false });
    return (doc?.documentName === "Item" ? doc : doc?.item) ?? null;
  } catch (err) { return null; }
}

const activeEnchantments = item => [...(item?.effects ?? [])]
  .filter(e => e.type === "enchantment" && !e.disabled && e.active !== false && !e.duration?.expired);

/** Same order dnd5e uses: the spell's own ability, its class, then the creature's spellcasting ability. */
function spellAbility(spell, actor) {
  return spell?.system?.availableAbilities?.first?.() ?? actor?.spellcastingAbility ?? actor?.system?.attributes?.spellcasting ?? null;
}

/** The True Strike spell behind an active enchantment on the weapon, or null. */
function enchantingSpell(item) {
  for (const e of activeEnchantments(item)) {
    const spell = originItem(e.system?.origin?.activity ?? e.origin);
    if (identifierOf(spell) === IDENTIFIER) return spell;
  }
  return null;
}

/** A weapon bonded with the Pact of the Blade feature's enchant activity. The name is not checked. */
function isPactWeapon(item) {
  return activeEnchantments(item).some(e => identifierOf(originItem(e.system?.origin?.activity)) === "pact-of-the-blade");
}

/** The price in Copper Pieces, or null for a currency dnd5e does not list. */
function priceInCopper(item) {
  const { value, denomination } = item.system?.price ?? {};
  const conversion = CONFIG.DND5E?.currencies?.[denomination]?.conversion;
  if (!conversion) {
    log().debug("true strike: unknown currency, price check passed", { weapon: item.name, denomination });
    return null;
  }
  return (Number(value) || 0) * 100 / conversion;
}

/** Worth 1 CP or more. dnd5e stores an unset price as 0, so a simple or martial weapon at 0 passes. */
function worthOneCopper(item) {
  const type = item.system?.type?.value;
  if (type === "natural") return false;
  const cp = priceInCopper(item);
  if (cp === null || cp >= 1) return true;
  if (cp === 0 && ["simpleM", "simpleR", "martialM", "martialR"].includes(type)) {
    log().debug("true strike: price not set, price check passed", { weapon: item.name });
    return true;
  }
  return false;
}

/** The material component: "a weapon with which you have proficiency and that is worth 1+ CP". */
function weaponCheck(item) {
  const proficient = Number(item.system?.proficiencyMultiplier) >= 1;
  const worth = worthOneCopper(item);
  return { ok: proficient && worth, proficient, worth };
}

/**
 * {k: "A", a: spellcasting ability, m: its modifier, n: extra Radiant d6, x: Extra Attack, s: ability swap helps},
 * {k: "B", a, m}, {k: "C", p: not proficient, w: under 1 CP} or null.
 */
export function trueStrikeData(config, x) {
  const sub = config?.subject;
  const { actor, item, abilityId } = x;
  if (!actor || item?.type !== "weapon" || sub?.attack?.type?.classification !== "weapon") return null;

  const enchanted = enchantingSpell(item);
  const spells = enchanted ? [enchanted]
    : [...(actor.items ?? [])].filter(i => i.type === "spell" && identifierOf(i) === IDENTIFIER);
  if (!spells.length) return null;
  const weapon = weaponCheck(item);
  // Case C shows on any attack with the enchanted weapon, the Spellcasting Attack included.
  if (!weapon.ok) return enchanted ? { k: "C", p: !weapon.proficient, w: !weapon.worth } : null;

  if (sub.attack.flat || sub.attack.ability === "spellcasting") return null;
  const used = actor.system?.abilities?.[abilityId]?.mod;
  if (typeof used !== "number") return null;

  let best = null;
  for (const spell of spells) {
    const a = spellAbility(spell, actor);
    const m = actor.system.abilities?.[a]?.mod;
    if (typeof m === "number" && (!best || m > best.m)) best = { a, m };
  }
  if (!best || best.a === abilityId) return null;

  if (enchanted) return best.m === used ? null : { k: "B", ...best };
  const n = trueStrikeDice(actor.system.details?.level);
  // A pact weapon can already use the spellcasting ability through its own Spellcasting Attack.
  const pact = isPactWeapon(item);
  const own = pact ? actor.system.abilities?.[actor.system.attributes?.spellcasting]?.mod : undefined;
  const swap = best.m > Math.max(used, own ?? used);
  if (!swap && n < 1) return null;
  const has = ids => [...(actor.items ?? [])].some(i => i.type === "feat" && ids.has(identifierOf(i)));
  const extra = has(EXTRA_ATTACK) || (pact && has(PACT_EXTRA_ATTACK));
  return { k: "A", ...best, n, x: extra, s: swap };
}

/** {title, text, hit: [lines], extra, fix} for the panel, or null. `targets` are {ac} with a numeric AC. */
export function trueStrikeLesson(lessons, roll, targets = []) {
  const ts = lessons?.ts;
  if (!ts || !cfg.trueStrikeNote) return null;
  const say = (key, data) => game.i18n.format(`ROLLLESSONS.trueStrike.${key}`, data);
  if (ts.k === "C") {
    const why = [ts.p ? say("notProficient") : null, ts.w ? say("underOneCopper") : null].filter(Boolean);
    return { title: say("titleC"), text: [say("textC"), ...why].join(" "), hit: [], extra: null, fix: say("fixC") };
  }
  const used = lessons.c.m;
  const names = { spell: label(ts.a), n: signed(ts.m), attack: label(lessons.c.a), m: signed(used), dice: `${ts.n}d6` };
  if (ts.k === "B") {
    return { title: say("titleB"), text: say("textB", names), hit: [], extra: null, fix: say("fixB") };
  }
  const swap = ts.s ?? ts.m > used; // rolls made before 1.11.0 have no s
  const key = swap ? (ts.n >= 1 ? "textSwapDice" : "textSwap") : "textDice";
  const natural = roll?.dice?.[0]?.total;
  const total = (roll?.total ?? 0) + (ts.m - used);
  const hit = [];
  if (swap && natural !== 1 && natural !== 20 && !roll?.isFumble && !roll?.isCritical) {
    const acs = targets.map(t => t.ac).filter(ac => typeof ac === "number" && roll.total < ac && total >= ac);
    for (const ac of new Set(acs)) hit.push(say("wouldHit", { total, ac }));
  }
  return { title: say("titleA"), text: say(key, names), hit, extra: ts.x ? say("extraAttack") : null, fix: say("fixA") };
}

/**
 * True Strike's extra Radiant d6s at a character level, the enchantment's own formula
 * (floor((@details.level + 1) / 6))d6: none below 5, then 1 at 5, 2 at 11, 3 at 17 (2024 PHB, Cantrip Upgrade).
 */
export function trueStrikeDice(level) {
  return Math.floor(((Number(level) || 0) + 1) / 6);
}

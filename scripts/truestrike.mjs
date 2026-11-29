/*
 * True Strike reminder (2024 PHB cantrip), shown on weapon attack panels.
 * Case A: the creature knows True Strike but attacked without casting it.
 * Case B: the weapon carries True Strike, but the roll did not use the spellcasting ability.
 * trueStrikeData runs when the roll is built and is stored on the roll (lessons.ts).
 * trueStrikeLesson turns it into text when the panel is drawn, because targets are known then.
 */
import { cfg } from "./settings.mjs";

const IDENTIFIER = "true-strike";
const EXTRA_ATTACK = new Set(["extra-attack", "two-extra-attacks", "three-extra-attacks"]);

const identifierOf = item => item?.system?.identifier || item?.identifier;
const signed = n => (n >= 0 ? `+${n}` : `${n}`);
const label = id => CONFIG.DND5E?.abilities?.[id]?.label ?? id;

function docFrom(uuid) {
  try { return uuid ? fromUuidSync(uuid) : null; } catch (err) { return null; }
}

/** Same order dnd5e uses: the spell's own ability, its class, then the creature's spellcasting ability. */
function spellAbility(spell, actor) {
  return spell?.system?.availableAbilities?.first?.() ?? actor?.spellcastingAbility ?? actor?.system?.attributes?.spellcasting ?? null;
}

/** The True Strike spell behind an active enchantment on the weapon, or null. */
function enchantingSpell(item) {
  for (const e of item?.effects ?? []) {
    if (e.type !== "enchantment" || e.disabled || e.active === false || e.duration?.expired) continue;
    const origin = docFrom(e.system?.origin?.activity ?? e.origin);
    const spell = origin?.documentName === "Item" ? origin : origin?.item;
    if (identifierOf(spell) === IDENTIFIER) return spell;
  }
  return null;
}

/** {k: "A"|"B", a: spellcasting ability, m: its modifier, n: extra Radiant d6, x: Extra Attack} or null. */
export function trueStrikeData(config, x) {
  const sub = config?.subject;
  const { actor, item, abilityId } = x;
  if (!actor || item?.type !== "weapon" || sub?.attack?.type?.classification !== "weapon") return null;
  if (sub.attack.flat || sub.attack.ability === "spellcasting") return null;
  const used = actor.system?.abilities?.[abilityId]?.mod;
  if (typeof used !== "number") return null;

  const enchanted = enchantingSpell(item);
  const spells = enchanted ? [enchanted]
    : [...(actor.items ?? [])].filter(i => i.type === "spell" && identifierOf(i) === IDENTIFIER);
  let best = null;
  for (const spell of spells) {
    const a = spellAbility(spell, actor);
    const m = actor.system.abilities?.[a]?.mod;
    if (typeof m === "number" && (!best || m > best.m)) best = { a, m };
  }
  if (!best || best.a === abilityId) return null;

  if (enchanted) return best.m === used ? null : { k: "B", ...best };
  // The enchantment's own formula: (floor((@details.level + 1) / 6))d6.
  const n = Math.floor(((Number(actor.system.details?.level) || 0) + 1) / 6);
  if (best.m <= used && n < 1) return null;
  const extra = [...(actor.items ?? [])].some(i => i.type === "feat" && EXTRA_ATTACK.has(identifierOf(i)));
  return { k: "A", ...best, n, x: extra };
}

/** {title, text, hit: [lines], extra, fix} for the panel, or null. `targets` are {ac} with a numeric AC. */
export function trueStrikeLesson(lessons, roll, targets = []) {
  const ts = lessons?.ts;
  if (!ts || !cfg.trueStrikeNote) return null;
  const say = (key, data) => game.i18n.format(`ROLLLESSONS.trueStrike.${key}`, data);
  const used = lessons.c.m;
  const names = { spell: label(ts.a), n: signed(ts.m), attack: label(lessons.c.a), m: signed(used), dice: `${ts.n}d6` };
  if (ts.k === "B") {
    return { title: say("titleB"), text: say("textB", names), hit: [], extra: null, fix: say("fixB") };
  }
  const key = ts.m > used ? (ts.n >= 1 ? "textSwapDice" : "textSwap") : "textDice";
  const natural = roll?.dice?.[0]?.total;
  const total = (roll?.total ?? 0) + (ts.m - used);
  const hit = [];
  if (natural !== 1 && natural !== 20 && !roll?.isFumble && !roll?.isCritical) {
    const acs = targets.map(t => t.ac).filter(ac => typeof ac === "number" && roll.total < ac && total >= ac);
    for (const ac of new Set(acs)) hit.push(say("wouldHit", { total, ac }));
  }
  return { title: say("titleA"), text: say(key, names), hit, extra: ts.x ? say("extraAttack") : null, fix: say("fixA") };
}

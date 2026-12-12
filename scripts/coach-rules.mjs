// Coaching rules, pure: no Foundry documents. coach.mjs reads actors into these plain shapes.
// 2024 PHB, Playing the Game, Bonus Actions: a Bonus Action only when a feature, spell or other ability says
// you can do something as a Bonus Action; only one on your turn; anything that stops you taking actions also
// stops Bonus Actions. Rules Glossary, Heroic Inspiration: spend it to reroll any die right after rolling it.

/** dnd5e activation type of a Bonus Action. */
export const BONUS = "bonus";
/** dnd5e activation type of an Action. */
export const ACTION = "action";
/** At most this many option names in a tip or a summary line. */
export const MAX_NAMES = 3;
/** Spellcasting methods that need the spell prepared and a slot (dnd5e 6 CONFIG.DND5E.spellcasting). */
const SLOT_METHODS = new Set(["spell", "pact"]);

/** A limited use with none left: max above 0 and value not above 0. */
const spent = uses => Number(uses?.max) > 0 && !(Number(uses?.value) > 0);

/** Whether a spell can be cast now: prepared (when its method prepares), not ritual-only, a slot of its level or higher. */
export function spellReady(spell, slots) {
  if (!spell) return true;
  if (spell.method === "ritual") return false;
  if (!SLOT_METHODS.has(spell.method)) return true;
  if (!(spell.prepared >= 1)) return false;
  const level = Number(spell.level) || 0;
  if (level < 1) return true;
  for (const [n, value] of Object.entries(slots?.levels ?? {})) if (Number(n) >= level && value > 0) return true;
  return (slots?.pact?.value ?? 0) > 0 && (slots?.pact?.level ?? 0) >= level;
}

/**
 * Names of things the creature can still do as a Bonus Action. items: [{ name, uses, spell, activities:
 * [{ activation, uses }] }]; slots: { levels: { 1: value, ... }, pact: { level, value } }.
 */
export function bonusOptions(items, slots) {
  const names = [];
  for (const it of items ?? []) {
    if (!it?.name || names.includes(it.name) || spent(it.uses) || !spellReady(it.spell, slots)) continue;
    if ((it.activities ?? []).some(a => a.activation === BONUS && !spent(a.uses))) names.push(it.name);
  }
  return names;
}

/**
 * The one tip for this turn, or null. turn: { action, bonus, tipped }. Shown after the Action is used, once.
 * Bonus Action options first, then Heroic Inspiration.
 */
export function tipFor(turn, { options = [], heroic = false } = {}) {
  if (!turn || turn.tipped || !turn.action) return null;
  if (!turn.bonus && options.length) return { kind: "bonus", names: options.slice(0, MAX_NAMES) };
  if (heroic) return { kind: "heroic" };
  return null;
}

/**
 * End-of-combat lines, one per combatant with something missed. records: finished turns
 * [{ combatantId, name, options, bonus, heroic }]. A turn misses the Bonus Action when it had options and used none.
 * Heroic Inspiration is "held" when the creature had it on every one of its turns.
 */
export function summarize(records) {
  const by = new Map();
  for (const r of records ?? []) {
    let s = by.get(r.combatantId);
    if (!s) by.set(r.combatantId, s = { name: r.name, turns: 0, missed: 0, options: [], heroicTurns: 0 });
    s.turns++;
    if (r.heroic) s.heroicTurns++;
    if (r.options?.length && !r.bonus) {
      s.missed++;
      for (const o of r.options) if (!s.options.includes(o)) s.options.push(o);
    }
  }
  return [...by.values()]
    .map(s => ({ name: s.name, turns: s.turns, missed: s.missed, options: s.options.slice(0, MAX_NAMES), heroicHeld: s.heroicTurns > 0 && s.heroicTurns === s.turns }))
    .filter(s => s.missed > 0 || s.heroicHeld);
}

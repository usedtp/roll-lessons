// Breakdowns for rolls dnd5e did not build: typed in chat (/roll 1d20+5), made by a macro, or inline in a
// message ([[1d20+5]]). Such a roll carries no record of where its numbers came from, so the panel explains the
// dice and the typed numbers, and says that a roll from the character sheet would name each source.
import { cfg } from "./settings.mjs";
import { signed } from "./util.mjs";
import { el, row, note } from "./panel/parts.mjs";

const t = key => game.i18n.localize(`ROLLLESSONS.typed.${key}`);
const f = (key, data) => game.i18n.format(`ROLLLESSONS.typed.${key}`, data);

/**
 * A plain roll with no Roll Lessons stamp: typed, from a macro, or inline. In a dnd5e world a typed roll is a
 * dnd5e BasicRoll (dnd5e 6 makes it CONFIG.Dice.rolls[0], which Roll.create uses); `new Roll()` in a macro is a
 * Roll. D20Roll and DamageRoll are dnd5e's own rolls and never count.
 */
export function isPlainRoll(roll) {
  if (!roll || roll.options?.rollLessons) return false;
  return roll.constructor === globalThis.Roll || (!!CONFIG.Dice?.BasicRoll && roll.constructor === CONFIG.Dice.BasicRoll);
}

/** A roll table draw also posts a plain roll; its card already says what was drawn. */
function isTableDraw(message) {
  return !!(message?.flags?.core?.RollTable ?? message?.getFlag?.("core", "RollTable"));
}

const isOperator = term => typeof term?.operator === "string";
const isDie = term => term?.faces !== undefined && Array.isArray(term?.results);
const isNumber = term => !isDie(term) && typeof term?.number === "number" && term?.faces === undefined && !term?.terms && !term?.fn;

/** "2d20kh" as typed. */
export function dieFormula(term) {
  return `${term.number ?? ""}d${term.faces}${(term.modifiers ?? []).join("")}`;
}

/** Plain words for each die modifier: kh, kl, r, x and the rest. */
function modifierLines(term) {
  const out = [];
  for (const m of term.modifiers ?? []) {
    const code = String(m).match(/^[a-z]+/i)?.[0]?.toLowerCase() ?? "";
    if (code === "kh" || code === "k") out.push(t("keptHighest"));
    else if (code === "kl") out.push(t("keptLowest"));
    else if (code === "dh") out.push(t("droppedHighest"));
    else if (code === "dl" || code === "d") out.push(t("droppedLowest"));
    else if (code === "r" || code === "rr") out.push(t("rerolled"));
    else if (code === "x" || code === "xo") out.push(t("exploded"));
    else if (code === "min") out.push(f("minimum", { m }));
    else if (code === "max") out.push(f("maximum", { m }));
    else out.push(f("otherModifier", { m }));
  }
  return out;
}

/** Advantage or Disadvantage typed by hand: 2d20kh or 2d20kl (2024 PHB: roll two d20s, use the higher or lower). */
function d20Mode(term) {
  if (!isDie(term) || term.faces !== 20 || term.number !== 2) return 0;
  const m = (term.modifiers ?? []).map(x => String(x).toLowerCase());
  if (m.some(x => /^kh1?$/.test(x) || x === "k" || /^dl1?$/.test(x))) return 1;
  if (m.some(x => /^kl1?$/.test(x) || /^dh1?$/.test(x))) return -1;
  return 0;
}

/** The panel body for a plain roll. Rows follow the formula, each with its sign. */
export function typedBody(roll) {
  const beginner = cfg.detail === "beginner";
  const body = el("div", "rl-body rl-typed");
  if (beginner) body.append(note(t("whatTitle"), [t("whatText")]));
  let sign = 1;
  let scaled = false;
  for (const term of roll.terms ?? []) {
    if (isOperator(term)) {
      if (term.operator === "*" || term.operator === "/" || term.operator === "%") scaled = true;
      sign = term.operator === "-" ? -1 : 1;
      continue;
    }
    if (isDie(term)) {
      const kept = term.results.filter(r => r.active !== false && !r.discarded).map(r => r.result);
      const dropped = term.results.filter(r => r.active === false || r.discarded).map(r => r.result);
      const total = typeof term.total === "number" ? term.total : kept.reduce((a, b) => a + b, 0);
      const rolled = dropped.length
        ? f("keptDropped", { kept: kept.join(", "), dropped: dropped.join(", ") })
        : f("rolled", { results: kept.join(", ") });
      const lines = modifierLines(term).map(text => ({ text }));
      const mode = d20Mode(term);
      if (mode && beginner) lines.push({ text: t(mode === 1 ? "advantage" : "disadvantage") });
      body.append(row(`${sign < 0 ? "-" : ""}${total}`, `${sign < 0 ? "-" : ""}${dieFormula(term)}: ${rolled}`, "", false, lines));
    } else if (isNumber(term)) {
      body.append(row(signed(sign * term.number), t("number"), beginner ? t("numberText") : "", false));
    } else {
      const value = Number(term.total);
      const label = String(term.formula ?? term.expression ?? term.term ?? "");
      if (Number.isFinite(value)) body.append(row(signed(sign * value), f("part", { part: label }), "", false));
    }
    sign = 1;
  }
  if (scaled) body.append(note(t("scaledTitle"), [t("scaledText")]));
  const total = el("div", "rl-total");
  total.append(el("div", "rl-value", String(roll.total ?? "")));
  total.append(el("div", "rl-label", game.i18n.localize("ROLLLESSONS.panel.total")));
  body.append(total);
  return body;
}

/** Rolls on a typed or macro roll card that get a panel. */
export function typedRolls(message) {
  if (!cfg.typedRolls || !message?.isRoll || isTableDraw(message)) return [];
  return (message.rolls ?? []).map((roll, i) => (isPlainRoll(roll) ? i : -1)).filter(i => i >= 0);
}

/** The roll behind an inline roll result ([[1d20+5]]), or null when it is hidden or unreadable. */
export function inlineRoll(a) {
  const raw = a?.dataset?.roll;
  if (!raw || /\?\?\?/.test(a.textContent ?? "")) return null;
  for (const decode of [s => decodeURIComponent(s), s => (typeof unescape === "function" ? unescape(s) : s), s => s]) {
    try {
      const data = JSON.parse(decode(raw));
      const roll = Roll.fromData(data);
      return Array.isArray(roll?.terms) && roll.terms.length && roll.total !== undefined ? roll : null;
    } catch (err) { /* try the next decoding */ }
  }
  return null;
}

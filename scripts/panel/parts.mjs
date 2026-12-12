// Building blocks of a breakdown panel: DOM rows and notes, effect lines, rule placeholders.
import { RuleBook } from "../rules.mjs";
import { log } from "../diag.mjs";
import { exLabel, appliedEarly } from "../effects.mjs";
import { signed, docFrom } from "../util.mjs";

export const t = key => game.i18n.localize(`ROLLLESSONS.${key}`);

/** A document from a UUID, or null. Strict, as the panel always read: an unloaded compendium entry is null. */
export const doc = uuid => docFrom(uuid, { strict: true });

export function abilityLabel(id) {
  return CONFIG.DND5E?.abilities?.[id]?.label ?? id;
}

/**
 * Label and explanation for a row whose rule text is missing, instead of a bare "Not identified".
 * The cause is shown in the panel and recorded in the roll log.
 */
export function missingRule(key, extra, message, kind) {
  const loaded = RuleBook.status.state === "ok";
  const reason = !loaded ? game.i18n.format("ROLLLESSONS.panel.rulesNotLoaded", { state: RuleBook.status.state, error: RuleBook.status.error ?? "" })
    : key ? game.i18n.format("ROLLLESSONS.panel.noRuleText", { key }) : t("panel.noKey");
  log().unclear(`${key}|${reason}`, "panel issue", { message: message?.id, kind, key, extra, reason, rules: { ...RuleBook.status }, messageId: message?.id });
  return { label: extra ? `${extra}` : t("panel.unknown"), text: reason };
}

export function el(tag, cls, text) {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text !== undefined) node.textContent = text;
  return node;
}

export function row(value, label, text, unknown, lines) {
  const r = el("div", unknown ? "rl-row rl-unknown" : "rl-row");
  r.append(el("div", "rl-value", value));
  const body = el("div");
  body.append(el("div", "rl-label", label));
  if (text) body.append(el("div", "rl-text", text));
  for (const line of lines ?? []) body.append(el("div", line.fix ? "rl-fix" : line.warn ? "rl-warn" : "rl-ex", line.text));
  r.append(body);
  return r;
}

export const fmtV = v => (typeof v === "number" ? signed(v) : String(v));

/** "How to fix" line for a warning, with concrete steps. */
export const fixLine = (key, data) => ({ fix: true, text: game.i18n.format(`ROLLLESSONS.fix.${key}`, data) });

/**
 * Lines under a row for each effect behind it: the rule sentence, the amount in words, the duration,
 * and timing warnings. `early` holds the save's activity and item, to spot an effect applied too soon.
 */
export function exLines(list, early, extra, who) {
  const lines = [];
  for (const ex of list ?? []) {
    // Name the effect unless the row label already does.
    const named = list.length === 1 && extra && String(extra).includes(ex.n);
    const head = named ? "" : `${exLabel(ex)}${list.length > 1 && ex.v !== undefined ? ` (${fmtV(ex.v)})` : ""}: `;
    let text = `${head}${ex.s ?? t("panel.noSentence")}`;
    if (ex.f) text += ` ${game.i18n.format("ROLLLESSONS.panel.amount", { formula: ex.f })}`;
    if (ex.d) text += ` ${game.i18n.format("ROLLLESSONS.panel.duration", { duration: ex.d })}`;
    lines.push({ text });
    if (!ex.s) lines.push(fixLine("noSentence", { name: ex.n }));
    const warns = [...(ex.w ?? [])];
    const tooSoon = early ? appliedEarly(ex, early) : false;
    if (tooSoon === "yes") warns.splice(0, warns.length, "early", ...warns.filter(w => w === "expired"));
    else if (tooSoon) warns.unshift("earlyMaybe");
    for (const w of warns) {
      const key = { once: "warnOnce", used: "warnUsed", expired: "warnExpired", early: "warnEarly", earlyMaybe: "warnEarlyMaybe" }[w];
      if (key) {
        lines.push({ warn: true, text: game.i18n.format(`ROLLLESSONS.panel.${key}`, { name: ex.n, source: early?.name ?? ex.o ?? "" }) });
        lines.push(fixLine(w, { name: ex.n, who: who || "the creature" }));
      }
    }
  }
  return lines;
}

/** One advantage or disadvantage reason: a plain string, or an effect explanation. */
export function reasonLine(r) {
  if (typeof r === "string") return r;
  let text = exLabel(r);
  if (r.s) text += `: ${r.s}`;
  if (r.d) text += ` ${game.i18n.format("ROLLLESSONS.panel.duration", { duration: r.d })}`;
  return text;
}

export function note(title, lines) {
  const n = el("div", "rl-note");
  n.append(el("div", "rl-note-title", title));
  const ul = el("ul");
  for (const line of lines) {
    if (line && typeof line === "object") ul.append(el("li", line.fix ? "rl-fix" : line.warn ? "rl-warn" : "", line.text));
    else ul.append(el("li", "", line));
  }
  n.append(ul);
  return n;
}

/** Placeholder values for rule text, expanded from the compact stored context. */
export function expandCtx(c = {}) {
  return {
    ability: c.a ? abilityLabel(c.a) : undefined,
    score: c.s,
    mod: c.m !== undefined ? signed(c.m) : undefined,
    prof: c.p,
    level: c.l,
    cr: c.cr,
    base: c.sc?.b,
    slot: c.sc?.s,
    spellLevel: c.sc?.z || undefined
  };
}

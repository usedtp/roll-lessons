import { RuleBook } from "./rules.mjs";
import { cfg } from "./settings.mjs";
import { isD20Kind } from "./breakdown.mjs";
import { log } from "./diag.mjs";
import { reportBar } from "./report.mjs";
import { signed } from "./util.mjs";
import { t, missingRule, el, row, fmtV, fixLine, exLines, reasonLine, note, expandCtx } from "./panel/parts.mjs";
import { saveSource, saveNotes } from "./panel/save.mjs";
import { canSeeChallenge } from "./visibility.mjs";
import { attackNotes, trueStrikeRow } from "./panel/attack.mjs";
import { defenseNotes } from "./panel/defense.mjs";
import { masteryNote } from "./panel/mastery.mjs";
import { injectHeroic } from "./heroic.mjs";
import { typedBody, typedRolls, inlineRoll } from "./typed.mjs";

/** Sign of each dice group in a formula, in order: "1d4 + -1d4" -> [1, -1]. Exported for tests. */
export function diceSigns(formula) {
  const out = [];
  const re = /([+\-\s]*)(\d*d\d+)/gi;
  let m;
  while ((m = re.exec(String(formula)))) out.push(((m[1].match(/-/g) ?? []).length % 2) ? -1 : 1);
  return out;
}

/**
 * Flat part of a roll's total: every term without dice, signed. Counts bracketed and function terms
 * such as "(max(1,3))", which 1.4.0 missed (it read numbers only and showed a false "Added after" row).
 */
export function flatTotal(roll) {
  let sign = 1;
  let sum = 0;
  for (const term of roll?.terms ?? []) {
    if (typeof term.operator === "string") { sign = term.operator === "-" ? -1 : 1; continue; }
    if (term.faces === undefined && !term.dice?.length) {
      const v = Number(term.total ?? term.number ?? 0);
      if (Number.isFinite(v)) sum += sign * v;
    }
    sign = 1;
  }
  return sum;
}

/** Builds the panel body. Called only when the panel is opened. */
export function buildBody(roll, L, message) {
  const beginner = cfg.detail === "beginner";
  const isD20 = isD20Kind(L.k);
  const opts = roll.options ?? {};
  const ctx = expandCtx(L.c);
  const body = el("div", "rl-body");
  const dice = [...(roll.dice ?? [])];
  const mode = opts.advantageMode ?? 0;

  if (isD20 && dice.length) {
    const die = dice.shift();
    const res = die.results ?? [];
    const kept = res.filter(r => r.active && !r.discarded).map(r => r.result);
    const dropped = res.filter(r => r.discarded || !r.active).map(r => r.result);
    const base = RuleBook.describe(mode === 1 ? "advantage" : mode === -1 ? "disadvantage" : "d20", ctx);
    let detail = dropped.length ? `${t("panel.kept")}: ${kept.join(", ")}. ${t("panel.dropped")}: ${dropped.join(", ")}` : `${t("panel.rolledDie")}: ${kept.join(", ")}`;
    if (beginner && base?.text) detail += `. ${base.text}`;
    body.append(row(String(die.total ?? kept[0] ?? "?"), game.i18n.format("ROLLLESSONS.panel.dieRoll", { faces: die.faces }), detail));
    if (mode !== 0) {
      const names = (mode === 1 ? L.r?.a : L.r?.d) ?? [];
      const lines = names.length ? names.map(reasonLine) : [t("panel.noReason")];
      if (L.r?.o) lines.push(...L.r.o.map(reasonLine));
      body.append(note(`${mode === 1 ? t("panel.advantage") : t("panel.disadvantage")}: ${t("panel.reasons")}`, lines));
    }
  }

  let sum = 0;
  const early = saveSource(message, L.k);
  for (const [key, value, extra, , ex] of L.i) {
    const d = key ? RuleBook.describe(key, { ...ctx, status: extra, source: extra }) : null;
    if (d && extra && RuleBook.data[key]?.showSource) d.title = `${d.title}: ${extra}`;
    const lines = ex?.length ? exLines(ex, early, extra, message?.speaker?.alias) : [];
    const isMod = /^mod\.(attack|damage)$/.test(key ?? "");
    let text = beginner && (!lines.length || isMod) ? d?.text : "";
    // Why the attack uses this ability: melee Strength, ranged Dexterity, Finesse, spellcasting, or an effect.
    if (beginner && isMod && L.c?.ab) {
      const why = RuleBook.describe(`abilityWhy.${L.c.ab}`, ctx)?.text;
      if (why) text = [text, why].filter(Boolean).join(" ");
    }
    if (key === "mod.missing") {
      lines.push({ warn: true, text: t("panel.warnNoMod") });
      lines.push(fixLine("noMod", { expected: String(extra ?? "").replace(/^expected\s*/, "").replace(/\s*[+-]\d+$/, "") || t("fix.theRightAbility") }));
    }
    if (key && RuleBook.data[key]?.showPart && extra) text = [text, `${t("panel.fromPart")}: ${extra}`].filter(Boolean).join(" ");
    if (typeof value === "number") {
      sum += value;
      if (d) body.append(row(signed(value), d.title, text, false, lines));
      else {
        const m = missingRule(key, extra, message, L.k);
        body.append(row(signed(value), m.label, m.text, true, lines));
      }
    } else {
      // Dice item: match it to the dice that were rolled for it.
      const formula = String(value).replace(/^-/, "");
      const neg = String(value).startsWith("-");
      const count = (formula.match(/\d*d\d+/gi) ?? []).length;
      const used = dice.splice(0, count);
      // Each dice group keeps its own sign: a bonus of "1d4 + -1d4" (Bless and a penalty together) nets the two.
      const signs = diceSigns(formula);
      const rolled = used.length ? used.reduce((a, x, j) => a + (signs[j] ?? 1) * (x.total ?? 0), 0) : null;
      // Flat numbers inside the same formula, e.g. the +1 in a situational "1d4 + 1".
      let flat = 0;
      try {
        const f = formula.replace(/\d*d\d+[a-z0-9<>=]*/gi, "0");
        if (/^[\d\s+\-*/().]+$/.test(f)) flat = Roll.safeEval(f) || 0;
      } catch (err) { flat = 0; }
      sum += (neg ? -1 : 1) * flat;
      // Dice results are shown without a plus sign so they never read as a modifier.
      const shown = rolled === null ? String(value) : `${neg ? "-" : ""}${rolled + flat}`;
      const faces = used.map(x => (x.results ?? []).filter(r => r.active !== false).map(r => r.result).join(", ")).join("; ");
      const actual = used.map(x => `${x.number}d${x.faces}`).join(" + ");
      const asWritten = (formula.match(/\d*d\d+/gi) ?? []).map(s => (/^d/i.test(s) ? `1${s}` : s)).join(" + ");
      // Level-scaled dice (cantrips) show the dice actually rolled, not the formula behind them.
      const actualOnly = key && RuleBook.data[key]?.showActualDice && actual;
      const crit = roll.isCritical || opts.isCritical;
      const doubled = actualOnly ? "" : (actual && actual !== asWritten ? ` (${t("panel.critDoubled")} ${actual})` : "");
      const written = actualOnly ? `${actual}${crit ? ` (${t("panel.critIncluded")})` : ""}` : formula;
      const flatNote = flat ? `, ${signed(flat)}` : "";
      let title = d?.title;
      if (!d) {
        const m = missingRule(key, extra, message, L.k);
        title = t("panel.unknown");
        text = m.text;
      }
      const label = rolled === null
        ? `${title} (${written})`
        : `${title}: ${written}${doubled} ${t("panel.rolled")} ${faces}${flatNote}`;
      body.append(row(shown, label, text, !d, lines));
    }
  }
  const critDamage = L.k === "damage" && (roll.isCritical || opts.isCritical);
  if (!critDamage) {
    const diff = flatTotal(roll) - sum;
    if (diff !== 0) {
      const d = RuleBook.describe("addedAfterBuild", ctx);
      body.append(row(signed(diff), d?.title ?? t("panel.unknownSource"), beginner ? d?.text : "", false));
    }
  }

  const traits = [];
  const add = (key, extra) => {
    const d = RuleBook.describe(key, extra ? { ...ctx, ...extra } : ctx);
    if (d) traits.push(d.text ? `${d.title}: ${d.text}` : d.title);
  };
  if (isD20) {
    if (opts.halflingLucky) add("halflingLucky");
    if (opts.elvenAccuracy && mode === 1) add("elvenAccuracy");
    if (opts.reliableTalent) add("reliableTalent");
    if (L.k === "attack" && typeof opts.criticalSuccess === "number" && opts.criticalSuccess < 20) {
      add("criticalRange", { threshold: opts.criticalSuccess });
    }
  }
  if (Number.isFinite(opts.minimum)) add("minimum", { minimum: opts.minimum });
  if (Number.isFinite(opts.maximum)) add("maximum", { maximum: opts.maximum });
  if (traits.length) body.append(note(t("panel.traits"), traits));

  if ((L.k === "damage" || L.k === "attack") && (roll.isCritical || opts.isCritical)) {
    const d = RuleBook.describe(opts.critical?.powerfulCritical ? "critical.powerful" : "critical", ctx);
    if (d) body.append(note(t("panel.criticalHit"), [d.text]));
  }

  if (L.c?.rg !== undefined) {
    const rage = typeof L.c.rg === "number" ? signed(L.c.rg) : t("panel.rageUnknown");
    const d = RuleBook.describe("rageMissing", { ...ctx, rage });
    if (d) body.append(note(d.title, [d.text, fixLine("rageMissing", { rage })]));
  }

  // Effects that would change this roll but are turned off (Rage that ran out, an unequipped item).
  if (L.off?.length) {
    const who = message?.speaker?.alias || t("fix.theCreature");
    const lines = L.off.flatMap(o => {
      const what = o.b !== undefined ? game.i18n.format("ROLLLESSONS.panel.offBonus", { value: fmtV(o.b) }) : t(o.m === 1 ? "panel.advantage" : "panel.disadvantage");
      return [game.i18n.format(`ROLLLESSONS.panel.off_${o.why}`, { name: o.o ? `${o.n} (${o.o})` : o.n, what }), fixLine(`off_${o.why}`, { name: o.n, who })];
    });
    body.append(note(t("panel.notApplied"), lines));
  }

  masteryNote(message, L, body);

  // Item-specific note, e.g. "item.magic-missile" in rules.json or the custom rule JSON.
  if (L.c?.id) {
    const d = RuleBook.describe(`item.${L.c.id}`, ctx);
    if (d) body.append(note(d.title, [d.text]));
  }

  if (L.k === "attack" && roll.isFumble) {
    const d = RuleBook.describe("naturalOne", ctx);
    if (d) body.append(note(d.title, [d.text]));
  }

  let outcomeShown = false;
  if (["save", "concentration", "death", "check", "skill", "tool"].includes(L.k)) outcomeShown = saveNotes(message, roll, body, L);
  if (L.k === "attack") {
    outcomeShown = attackNotes(message, roll, body);
    try { trueStrikeRow(message, roll, body, L); } catch (err) { log().error("true strike row failed", err, { messageId: message?.id }); }
  }
  if (L.k === "damage") defenseNotes(message, roll, body);
  if (!outcomeShown && typeof opts.target === "number" && L.k !== "attack" && canSeeChallenge(message)) {
    const d = RuleBook.describe("target", { ...ctx, target: opts.target });
    body.append(note(t("panel.target"), [d?.text || String(opts.target)]));
  }

  const total = el("div", "rl-total");
  total.append(el("div", "rl-value", String(roll.total ?? "")));
  total.append(el("div", "rl-label", t("panel.total")));
  body.append(total);
  return body;
}

/** Body shown when the rule text could not be loaded in this browser. Reopening the panel retries. */
function rulesFailedBody() {
  const body = el("div", "rl-body rl-failed");
  const s = RuleBook.status;
  body.append(row("!", t("panel.rulesFailedTitle"), game.i18n.format("ROLLLESSONS.panel.rulesFailedText", { error: s.error ?? s.state, url: s.url ?? "" }), true));
  return body;
}

/**
 * Lightweight shell: a closed <details> with a summary. The body is built on first open, and only once
 * the rule text is loaded (RuleBook.ready). A panel opened before that waits; if loading failed it shows
 * why and retries on the next open or when the rules finish loading.
 */
function shell(roll, L, index, message, { build = () => buildBody(roll, L, message), summary = t("panel.summary"), report = cfg.reportButtons } = {}) {
  const panel = el("details", "roll-lessons");
  panel.dataset.roll = String(index);
  panel.append(el("summary", "", summary));
  const fill = async () => {
    if (panel.dataset.built || panel.dataset.building) return;
    panel.dataset.building = "1";
    if (RuleBook.status.state === "failed") RuleBook.load();
    await RuleBook.ready;
    delete panel.dataset.building;
    panel.querySelector(":scope > .rl-body")?.remove();
    if (RuleBook.status.state !== "ok") {
      panel.dataset.failed = "1";
      panel.append(rulesFailedBody());
      panel.addEventListener("toggle", () => { if (panel.open) fill(); }, { once: true });
      return;
    }
    delete panel.dataset.failed;
    panel.dataset.built = "1";
    try { panel.append(build()); } catch (err) { log().error("render failed", err, { messageId: message?.id }); }
    if (report) {
      try { panel.append(reportBar({ panel, message, index, roll, L })); } catch (err) { log().error("report buttons failed", err, { messageId: message?.id }); }
    }
  };
  panel._rlFill = fill;
  if (cfg.expanded) { panel.open = true; fill(); }
  else panel.addEventListener("toggle", fill, { once: true });
  return panel;
}

/** Rule text finished loading: rebuild any panel that showed the failure notice. */
export function onRulesLoaded(status) {
  if (status?.state !== "ok") return;
  for (const panel of document.querySelectorAll(".roll-lessons[data-failed]")) panel._rlFill?.();
}

/**
 * A damage roll that can only ever total 0: every die has a count of 0 and there is no flat number.
 * Example: True Strike's extra Radiant dice, (floor((level + 1) / 6))d6, below character level 5.
 */
export function isEmptyRoll(roll) {
  const isDamage = roll?.constructor?.name === "DamageRoll" || roll?.options?.rollLessons?.k === "damage";
  if (!isDamage) return false;
  const dice = roll.dice ?? [];
  if (!dice.length || !dice.every(d => (d.number ?? 0) === 0)) return false;
  const flat = (roll.terms ?? []).some(t => t.faces === undefined && typeof t.number === "number" && t.number !== 0);
  return !flat && (roll.total ?? 0) === 0;
}

/** Hide the empty lines dnd5e draws for zero-dice damage rolls (no dice, value 0). */
function hideEmptyParts(html) {
  for (const part of html.querySelectorAll(".roll-breakdown .tooltip-part, .dice-tooltip .tooltip-part")) {
    const noDice = !part.querySelector(".dice-rolls li");
    const value = part.querySelector(".total .value")?.textContent?.trim();
    if (noDice && value === "0") part.classList.add("rl-hidden-zero");
  }
}

function visible(message) {
  return message?.isContentVisible !== false;
}

/** Saves and other results that dnd5e folds into the spell or ability card as summary lines. */
function injectSummaries(html) {
  for (const line of html.querySelectorAll(".card-summary[data-message-id]")) {
    if (line.nextElementSibling?.classList?.contains("roll-lessons")) continue;
    const linked = game.messages?.get(line.dataset.messageId);
    if (!linked || !visible(linked)) continue;
    linked.rolls?.forEach((roll, i) => {
      const L = roll.options?.rollLessons;
      if (L?.v !== 2) return;
      const panel = shell(roll, L, i, linked);
      panel.classList.add("rl-summary");
      line.after(panel);
    });
  }
}

/** Typed and macro rolls (/roll 1d20+5): dnd5e did not build them, so the panel explains the dice and numbers. */
function injectTyped(message, html) {
  const list = typedRolls(message);
  if (!list.length || html.querySelector(".roll-lessons.rl-typed-panel")) return;
  const anchors = html.querySelectorAll(".dice-roll");
  for (const i of list) {
    const roll = message.rolls[i];
    const panel = shell(roll, null, i, message, { build: () => typedBody(roll), report: false });
    panel.classList.add("rl-typed-panel");
    const anchor = anchors[i];
    if (anchor) { anchor.after(panel); anchor.parentElement?.classList.add("rl-host"); }
    else (html.querySelector(".message-content") ?? html).append(panel);
  }
}

/** Inline rolls in a message ([[1d20+5]]): one panel each, after the message text. */
function injectInline(message, html) {
  if (!cfg.typedRolls || html.querySelector(".roll-lessons.rl-inline-panel")) return;
  const host = html.querySelector(".message-content") ?? html;
  html.querySelectorAll(".inline-roll.inline-result").forEach((a, i) => {
    const roll = inlineRoll(a);
    if (!roll) return;
    const summary = game.i18n.format("ROLLLESSONS.typed.inlineSummary", { formula: roll.formula ?? "", total: roll.total });
    const panel = shell(roll, null, i, message, { build: () => typedBody(roll), summary, report: false });
    panel.classList.add("rl-inline-panel");
    host.append(panel);
  });
}

export function injectPanels(message, html) {
  if (!cfg.enabled || !visible(message)) return;
  if (cfg.visibility !== "gm" || game.user.isGM) addPanels(message, html);
  // After the panels, so the reminder sits right under the roll, above its closed breakdown.
  try { injectHeroic(message, html); } catch (err) { log().error("heroic reminder failed", err, { messageId: message?.id }); }
}

function addPanels(message, html) {
  try { injectSummaries(html); } catch (err) { log().error("summary panels failed", err); }
  try { injectInline(message, html); } catch (err) { log().error("inline roll panels failed", err, { messageId: message?.id }); }
  try { injectTyped(message, html); } catch (err) { log().error("typed roll panels failed", err, { messageId: message?.id }); }
  if (!message.isRoll) return;
  const rolls = message.rolls;
  if (!rolls?.some(r => r.options?.rollLessons?.v === 2)) return;
  if (html.querySelector(".roll-lessons:not(.rl-summary)")) return;

  const anchors = html.querySelectorAll(".dice-roll");
  const empty = cfg.hideZeroDamage ? rolls.map(isEmptyRoll) : rolls.map(() => false);
  if (empty.some(Boolean)) hideEmptyParts(html);
  rolls.forEach((roll, i) => {
    const L = roll.options?.rollLessons;
    if (L?.v !== 2 || empty[i]) return;
    const panel = shell(roll, L, i, message);
    const anchor = anchors[i];
    if (anchor) { anchor.after(panel); anchor.parentElement?.classList.add("rl-host"); }
    else (html.querySelector(".message-content") ?? html).append(panel);
  });
}

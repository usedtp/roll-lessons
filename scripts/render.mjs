import { RuleBook } from "./rules.mjs";
import { cfg, MODULE_ID } from "./settings.mjs";
import { isD20Kind } from "./breakdown.mjs";
import { log } from "./diag.mjs";
import { exLabel, appliedEarly } from "./effects.mjs";
import { reportBar } from "./report.mjs";
import { trueStrikeLesson } from "./truestrike.mjs";
import { canSeeChallenge, attackVisibility, canSeeCreature } from "./visibility.mjs";

const t = key => game.i18n.localize(`ROLLLESSONS.${key}`);
const signed = n => (n >= 0 ? `+${n}` : `${n}`);

/**
 * Label and explanation for a row whose rule text is missing, instead of a bare "Not identified".
 * The cause is shown in the panel and recorded in the roll log.
 */
function missingRule(key, extra, message, kind) {
  const loaded = RuleBook.status.state === "ok";
  const reason = !loaded ? game.i18n.format("ROLLLESSONS.panel.rulesNotLoaded", { state: RuleBook.status.state, error: RuleBook.status.error ?? "" })
    : key ? game.i18n.format("ROLLLESSONS.panel.noRuleText", { key }) : t("panel.noKey");
  log().unclear(`${message?.id}|${key}|${reason}`, "panel issue", { message: message?.id, kind, key, extra, reason, rules: { ...RuleBook.status }, messageId: message?.id });
  return { label: extra ? `${extra}` : t("panel.unknown"), text: reason };
}

function el(tag, cls, text) {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text !== undefined) node.textContent = text;
  return node;
}

function row(value, label, text, unknown, lines) {
  const r = el("div", unknown ? "rl-row rl-unknown" : "rl-row");
  r.append(el("div", "rl-value", value));
  const body = el("div");
  body.append(el("div", "rl-label", label));
  if (text) body.append(el("div", "rl-text", text));
  for (const line of lines ?? []) body.append(el("div", line.fix ? "rl-fix" : line.warn ? "rl-warn" : "rl-ex", line.text));
  r.append(body);
  return r;
}

const fmtV = v => (typeof v === "number" ? signed(v) : String(v));

/**
 * Lines under a row for each effect behind it: the rule sentence, the amount in words, the duration,
 * and timing warnings. `early` holds the save's activity and item, to spot an effect applied too soon.
 */
/** "How to fix" line for a warning, with concrete steps. */
const fixLine = (key, data) => ({ fix: true, text: game.i18n.format(`ROLLLESSONS.fix.${key}`, data) });

function exLines(list, early, extra, who) {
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

/** Sign of each dice group in a formula, in order: "1d4 + -1d4" -> [1, -1]. Exported for tests. */
export function diceSigns(formula) {
  const out = [];
  const re = /([+\-\s]*)(\d*d\d+)/gi;
  let m;
  while ((m = re.exec(String(formula)))) out.push(((m[1].match(/-/g) ?? []).length % 2) ? -1 : 1);
  return out;
}

/** One advantage or disadvantage reason: a plain string, or an effect explanation. */
function reasonLine(r) {
  if (typeof r === "string") return r;
  let text = exLabel(r);
  if (r.s) text += `: ${r.s}`;
  if (r.d) text += ` ${game.i18n.format("ROLLLESSONS.panel.duration", { duration: r.d })}`;
  return text;
}

/** The spell or ability a save is against, when the message names one. */
function saveSource(message, kind) {
  if (!["save", "concentration"].includes(kind)) return null;
  const activity = docFrom(message?.system?.activity?.uuid);
  if (!activity) return null;
  const cast = game.messages?.get(message?.system?.origin);
  return { activity: activity.uuid, item: activity.item?.uuid, name: activity.item?.name ?? activity.name, castAt: cast?.timestamp };
}

function note(title, lines) {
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
function expandCtx(c = {}) {
  return {
    ability: c.a ? (CONFIG.DND5E?.abilities?.[c.a]?.label ?? c.a) : undefined,
    score: c.s,
    mod: c.m !== undefined ? signed(c.m) : undefined,
    prof: c.p,
    level: c.l,
    cr: c.cr
  };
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

function docFrom(uuid) {
  try { return uuid ? fromUuidSync(uuid) : null; } catch (err) { return null; }
}

function abilityLabel(id) {
  return CONFIG.DND5E?.abilities?.[id]?.label ?? id;
}

/** Plain text of an item description, with enricher links reduced to their labels. */
function plainText(html) {
  const s = String(html ?? "")
    .replace(/@\w+\[[^\]]*\]\{([^}]*)\}/g, "$1")
    .replace(/@\w+\[([^\]]*)\]/g, "$1")
    .replace(/\[\[[^\]]*\]\](\{([^}]*)\})?/g, "$2")
    .replace(/<[^>]+>/g, " ");
  const div = document.createElement("div");
  div.innerHTML = s;
  return (div.textContent ?? "").replace(/\s+/g, " ").trim();
}

/** Sentences from the item's own text that say what happens on a failed or successful save. */
function saveOutcomeText(item) {
  const text = plainText(item?.system?.description?.value);
  if (!text) return [];
  return text.split(/(?<=[.!?])\s+/)
    .filter(s => /saving throw|failed save|successful save|on a failure|on a success|succeed|fail|half as much/i.test(s))
    .slice(0, 3);
}

/** Save against a spell or ability: how the DC was built, the result, and what it means. */
/**
 * What the save result means for the creature that rolled: half damage, no effect, or the effect happens.
 * Read from the spell or ability text; "half as much damage" marks a save that still takes half.
 */
function saveConsequence(ok, item, who) {
  const text = plainText(item?.system?.description?.value);
  const name = item?.name ?? "";
  if (ok && /half as much damage|half damage/i.test(text)) return game.i18n.format("ROLLLESSONS.panel.saveHalf", { who, item: name });
  return game.i18n.format(ok ? "ROLLLESSONS.panel.saveResisted" : "ROLLLESSONS.panel.saveTakesEffect", { who, item: name });
}

function saveNotes(message, roll, body, L) {
  const dc = roll.options?.target;
  if (typeof dc !== "number") return false;
  // dnd5e's Challenge Visibility hides the DC and the success or failure; the panel then says nothing about either.
  if (!canSeeChallenge(message)) return hiddenSaveNotes(message, body, L);
  const activity = docFrom(message?.system?.activity?.uuid);
  const lines = [];
  const isSave = ["save", "concentration"].includes(L?.k);
  const who = message?.speaker?.alias ?? "";
  if (activity && isSave) {
    const caster = activity.actor;
    const item = activity.item;
    const ability = abilityLabel(L?.c?.a ?? activity.save?.ability?.first?.());
    const calc = activity.save?.dc?.calculation;
    const abilityId = calc === "spellcasting" ? (item?.system?.ability || caster?.system?.attributes?.spellcasting) : (calc && caster?.system?.abilities?.[calc] ? calc : null);
    const m = abilityId ? caster?.system?.abilities?.[abilityId]?.mod : null;
    const p = caster?.system?.attributes?.prof;
    if (ability && item) lines.push(game.i18n.format("ROLLLESSONS.panel.saveWhyAbility", { item: item.name, ability }));
    if (cfg.detail === "beginner") lines.push(t("panel.saveWhat"));
    if (typeof m === "number" && typeof p === "number" && 8 + m + p === dc && canSeeCreature(caster)) {
      lines.push(game.i18n.format("ROLLLESSONS.panel.dcBuilt", { dc, caster: caster.name, ability: abilityLabel(abilityId), mod: signed(m), prof: signed(p) }));
    } else if (item) {
      lines.push(game.i18n.format("ROLLLESSONS.panel.dcSet", { dc, item: item.name }));
    }
    const ok = roll.isSuccess ?? roll.total >= dc;
    lines.push(`${game.i18n.format(ok ? "ROLLLESSONS.panel.saveSucceeded" : "ROLLLESSONS.panel.saveFailed", { total: roll.total, dc })} ${saveConsequence(ok, item, who)}`);
    const said = saveOutcomeText(item);
    if (said.length) lines.push(`${game.i18n.format("ROLLLESSONS.panel.spellSays", { item: item?.name ?? "" })} ${said.join(" ")}`);
    body.append(note(`${t("panel.saveAgainst")} ${item?.name ?? ""}`.trim(), lines));
    return true;
  }
  if (activity) {
    const caster = activity.actor;
    const item = activity.item;
    const calc = activity.save?.dc?.calculation;
    const abilityId = calc === "spellcasting" ? (item?.system?.ability || caster?.system?.attributes?.spellcasting) : (calc && caster?.system?.abilities?.[calc] ? calc : null);
    const m = abilityId ? caster?.system?.abilities?.[abilityId]?.mod : null;
    const p = caster?.system?.attributes?.prof;
    if (typeof m === "number" && typeof p === "number" && 8 + m + p === dc && canSeeCreature(caster)) {
      lines.push(game.i18n.format("ROLLLESSONS.panel.dcBuilt", { dc, caster: caster.name, ability: abilityLabel(abilityId), mod: signed(m), prof: signed(p) }));
    } else if (item) {
      lines.push(game.i18n.format("ROLLLESSONS.panel.dcSet", { dc, item: item.name }));
    }
    const ok = roll.isSuccess ?? roll.total >= dc;
    lines.push(game.i18n.format(ok ? "ROLLLESSONS.panel.saveSucceeded" : "ROLLLESSONS.panel.saveFailed", { total: roll.total, dc }));
    for (const s of saveOutcomeText(item)) lines.push(s);
    body.append(note(`${t("panel.saveAgainst")} ${item?.name ?? ""}`.trim(), lines));
    return true;
  }
  const ok = roll.isSuccess ?? roll.total >= dc;
  body.append(note(t("panel.target"), [game.i18n.format(ok ? "ROLLLESSONS.panel.saveSucceeded" : "ROLLLESSONS.panel.saveFailed", { total: roll.total, dc })]));
  return true;
}

/** A save whose DC this player may not see: why this ability, and what a save is; no DC, no outcome. */
function hiddenSaveNotes(message, body, L) {
  if (!["save", "concentration"].includes(L?.k)) return true;
  const activity = docFrom(message?.system?.activity?.uuid);
  const item = activity?.item;
  const lines = [];
  const ability = abilityLabel(L?.c?.a ?? activity?.save?.ability?.first?.());
  if (ability && item) lines.push(game.i18n.format("ROLLLESSONS.panel.saveWhyAbility", { item: item.name, ability }));
  if (cfg.detail === "beginner") lines.push(t("panel.saveWhat"));
  if (lines.length) body.append(note(`${t("panel.saveAgainst")} ${item?.name ?? ""}`.trim(), lines));
  return true;
}

function targetActor(t) {
  return docFrom(t?.actor) ?? docFrom(t?.token)?.actor ?? null;
}

/** Armor Class of a target: the one stored on the card, else the creature's own. */
function targetAC(tg) {
  const ac = tg.ac;
  return typeof ac !== "number" || ac >= 99 ? targetActor(tg)?.system?.attributes?.ac?.value : ac;
}

/** True Strike reminder row. Its value is not a number, so it never changes what the rows add up to. */
function trueStrikeRow(message, roll, body, L) {
  const targets = (message?.system?.targets ?? []).filter(tg => attackVisibility(targetActor(tg)).ac).map(tg => ({ ac: targetAC(tg) }));
  const lesson = trueStrikeLesson(L, roll, targets);
  if (!lesson) return;
  const beginner = cfg.detail === "beginner";
  const lines = [];
  if (beginner && lesson.extra) lines.push({ text: lesson.extra });
  for (const text of lesson.hit) lines.push({ warn: true, text });
  lines.push({ fix: true, text: lesson.fix });
  const node = row("!", lesson.title, beginner ? lesson.text : "", false, lines);
  node.classList.add("rl-truestrike");
  body.append(node);
}

/** Attack against each target's Armor Class. */
function attackNotes(message, roll, body) {
  const targets = message?.system?.targets ?? [];
  if (!targets.length) {
    body.append(note(t("panel.outcome"), [{ warn: true, text: t("panel.noTarget") }, { fix: true, text: t("fix.noTarget") }]));
    return true;
  }
  const die = roll.dice?.[0];
  const natural = die?.total;
  const lines = [];
  for (const tg of targets) {
    // dnd5e's Attack Result Visibility: a player may see nothing, the hit or miss only, or the AC too.
    const see = attackVisibility(targetActor(tg));
    if (!see.result) continue;
    const ac = see.ac ? targetAC(tg) : undefined;
    // A Critical Hit below 20 comes from an expanded critical range (such as Improved Critical).
    if (roll.isCritical && typeof natural === "number" && natural < 20) lines.push(game.i18n.format("ROLLLESSONS.panel.attackCritRange", { name: tg.name, n: natural }));
    else if (natural === 20 || roll.isCritical) lines.push(game.i18n.format("ROLLLESSONS.panel.attackCrit", { name: tg.name }));
    else if (natural === 1 || roll.isFumble) lines.push(game.i18n.format("ROLLLESSONS.panel.attackFumble", { name: tg.name }));
    else if (!see.ac) {
      const hit = attackHits(tg, roll);
      if (hit !== null) lines.push(game.i18n.format(hit ? "ROLLLESSONS.panel.attackHitNoAC" : "ROLLLESSONS.panel.attackMissNoAC", { name: tg.name }));
    } else if (typeof ac !== "number") lines.push(`${tg.name}: ${roll.total}`);
    else lines.push(game.i18n.format(roll.total >= ac ? "ROLLLESSONS.panel.attackHit" : "ROLLLESSONS.panel.attackMiss", { name: tg.name, total: roll.total, ac }));
  }
  if (!lines.length) return false;
  body.append(note(t("panel.outcome"), lines));
  return true;
}

/** Hit or miss against one target without showing its AC, or null when unknown. */
function attackHits(tg, roll) {
  const ac = targetAC(tg);
  return typeof ac === "number" ? roll.total >= ac : null;
}

/** Resistance, Immunity and Vulnerability of each target to this damage. */
function defenseNotes(message, roll, body) {
  const type = roll.options?.type;
  if (!type || ["healing", "temphp"].includes(type)) return;
  const targets = message?.system?.targets ?? [];
  if (!targets.length) return;
  const props = new Set(roll.options?.properties ?? []);
  const typeLabel = CONFIG.DND5E?.damageTypes?.[type]?.label ?? type;
  const total = roll.total ?? 0;
  const lines = [];
  for (const tg of targets) {
    const actor = targetActor(tg);
    if (!canSeeCreature(actor)) continue;
    const traits = actor?.system?.traits;
    if (!traits) continue;
    const has = k => {
      const tr = traits[k];
      const values = new Set(tr?.value ?? []);
      if (!values.has(type)) return false;
      const bypass = [...(tr?.bypasses ?? [])].some(b => props.has(b));
      return !bypass;
    };
    const source = k => {
      const names = [];
      for (const e of actor.appliedEffects ?? []) {
        if ((e.changes ?? []).some(c => c.key === `system.traits.${k}.value` && String(c.value).split(/[,\s]+/).includes(type))) names.push(e.name);
      }
      return names.length ? names.join(", ") : actor.name;
    };
    let amount = total;
    const parts = [];
    if (has("di")) { amount = 0; parts.push(game.i18n.format("ROLLLESSONS.panel.immune", { type: typeLabel, source: source("di") })); }
    else {
      if (has("dr")) { amount = Math.floor(amount / 2); parts.push(game.i18n.format("ROLLLESSONS.panel.resist", { type: typeLabel, source: source("dr") })); }
      if (has("dv")) { amount = amount * 2; parts.push(game.i18n.format("ROLLLESSONS.panel.vulnerable", { type: typeLabel, source: source("dv") })); }
    }
    if (!parts.length) continue;
    lines.push(`${tg.name}: ${parts.join(" ")} ${game.i18n.format("ROLLLESSONS.panel.takes", { amount })}`);
  }
  if (!lines.length) return;
  const d = RuleBook.describe("defenses", {});
  if (cfg.detail === "beginner" && d?.text) lines.push(d.text);
  body.append(note(t("panel.defenses"), lines));
}

/** Weapon Mastery shown on the attack card: the property's rule, and whether a feature grants it. */
function masteryNote(message, L, body) {
  const id = message?.system?.mastery;
  if (!id || !["attack", "damage"].includes(L.k)) return;
  const d = RuleBook.describe(`mastery.${id}`, {});
  const actor = docFrom(message?.system?.activity?.uuid)?.actor ?? null;
  const lines = [];
  if (d?.text) lines.push(d.text);
  if (actor) {
    const from = (actor.items ?? []).filter(i => /^Weapon Master(y)?$/i.test(i.name)).map(i => i.name);
    if (from.length) lines.push(game.i18n.format("ROLLLESSONS.panel.masteryFrom", { names: from.join(", ") }));
    else {
      lines.push({ warn: true, text: game.i18n.format("ROLLLESSONS.panel.masteryNoFeature", { name: actor.name }) });
      lines.push(fixLine("mastery", { name: actor.name, weapon: docFrom(message?.system?.activity?.uuid)?.item?.name ?? t("fix.thisWeapon") }));
    }
  }
  body.append(note(`${t("panel.mastery")}: ${d?.title ?? id}`, lines));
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
function shell(roll, L, index, message) {
  const panel = el("details", "roll-lessons");
  panel.dataset.roll = String(index);
  panel.append(el("summary", "", t("panel.summary")));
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
    try { panel.append(buildBody(roll, L, message)); } catch (err) { log().error("render failed", err, { messageId: message?.id }); }
    if (cfg.reportButtons) {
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

export function injectPanels(message, html) {
  if (!cfg.enabled) return;
  if (cfg.visibility === "gm" && !game.user.isGM) return;
  if (!visible(message)) return;
  try { injectSummaries(html); } catch (err) { log().error("summary panels failed", err); }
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

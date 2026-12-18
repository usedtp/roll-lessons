// Coaching: a short tip to a player on their own turn in combat (at most one per turn), and a summary of missed
// options whispered to the GM when a combat ends. Rules in coach-rules.mjs. Every client keeps its own record of
// the turns it saw (memory only: a reload starts a fresh record), so no socket and no flags are written.
import { cfg } from "./settings.mjs";
import { log } from "./diag.mjs";
import { docFrom } from "./util.mjs";
import { ACTION, BONUS, bonusOptions, tipFor, summarize } from "./coach-rules.mjs";

/** The open turn of each combat, by combat id. */
const open = new Map();
/** Finished turns of each combat, by combat id. */
const done = new Map();

const values = c => [...(c?.values?.() ?? c ?? [])];

/** An actor's items as coach-rules reads them. */
export function readItems(actor) {
  return values(actor?.items).map(i => ({
    name: i.name, uses: i.system?.uses,
    spell: i.type === "spell" ? { level: i.system?.level, method: i.system?.method, prepared: i.system?.prepared } : null,
    activities: values(i.system?.activities).map(a => ({ activation: a.activation?.type, uses: a.uses }))
  }));
}

/** An actor's spell slots as coach-rules reads them. */
export function readSlots(actor) {
  const s = actor?.system?.spells ?? {};
  const levels = {};
  for (let n = 1; n <= 9; n++) levels[n] = Number(s[`spell${n}`]?.value) || 0;
  return { levels, pact: { level: Number(s.pact?.level) || 0, value: Number(s.pact?.value) || 0 } };
}

/** Bonus Action options the actor has now; none while it cannot take actions (Incapacitated). */
export function optionsOf(actor) {
  if (!actor || actor.statuses?.has?.("incapacitated")) return [];
  return bonusOptions(readItems(actor), readSlots(actor));
}

const hasHeroic = actor => actor?.type === "character" && actor.system?.attributes?.inspiration === true;

/** The open turn record for this actor, in any combat, or null. */
export function turnFor(actor) {
  if (!actor) return null;
  for (const r of open.values()) if (r.actorUuid === actor.uuid) return r;
  return null;
}

function closeTurn(combatId) {
  const r = open.get(combatId);
  if (!r) return;
  open.delete(combatId);
  if (!done.has(combatId)) done.set(combatId, []);
  done.get(combatId).push(r);
}

function openTurn(combat) {
  const c = combat?.combatant;
  const actor = c?.actor;
  if (!(combat?.round > 0) || !actor || c.defeated) return;
  open.set(combat.id, {
    combatantId: c.id, actorUuid: actor.uuid, name: c.name || actor.name,
    options: optionsOf(actor), heroic: hasHeroic(actor), action: false, bonus: false, tipped: false
  });
}

/** updateCombat: a new turn or round closes the open turn and opens the next combatant's. */
export function onCombatUpdate(combat, changes) {
  if (!cfg.enabled || !combat || !changes || !("turn" in changes || "round" in changes)) return;
  try {
    closeTurn(combat.id);
    openTurn(combat);
  } catch (err) { log().error("coach: turn change", err, { combat: combat.id }); }
}

/** createChatMessage: a dnd5e usage card marks the Action or Bonus Action used, then maybe tips its player. */
export function onUsage(message) {
  if (!cfg.enabled || message?.type !== "usage") return;
  try {
    const activity = docFrom(message.system?.activity?.uuid ?? message.flags?.dnd5e?.activity?.uuid);
    const actor = activity?.item?.actor;
    const turn = turnFor(actor);
    if (!turn) return;
    const type = activity.activation?.type;
    if (type === ACTION) turn.action = true;
    else if (type === BONUS) turn.bonus = true;
    else return;
    if (!cfg.coachTips || game.user?.isGM || message.author?.id !== game.user?.id) return;
    if (actor.type !== "character" || !actor.isOwner) return;
    const tip = tipFor(turn, { options: optionsOf(actor), heroic: hasHeroic(actor) });
    if (!tip) return;
    turn.tipped = true;
    ui.notifications?.info(tipText(tip));
  } catch (err) { log().error("coach: usage card", err, { messageId: message?.id }); }
}

/** The tip a player reads. */
export function tipText(tip) {
  const i18n = game.i18n;
  const text = tip.kind === "bonus"
    ? i18n.format("ROLLLESSONS.coach.bonus", { names: tip.names.join(", ") })
    : i18n.localize("ROLLLESSONS.coach.heroic");
  if (cfg.detail !== "beginner") return text;
  return `${text} ${i18n.localize(`ROLLLESSONS.coach.${tip.kind}Rule`)}`;
}

const esc = s => String(s ?? "").replace(/[&<>"']/g, ch => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[ch]);

/** The summary rows of a combat so far (its open turn included), without changing the record. */
export function rowsFor(combatId) {
  const records = [...(done.get(combatId) ?? [])];
  if (open.has(combatId)) records.push(open.get(combatId));
  return summarize(records);
}

/** The GM's summary card HTML, or null when nothing was missed. */
export function summaryHtml(rows) {
  if (!rows?.length) return null;
  const i18n = game.i18n;
  const items = rows.map(r => {
    const parts = [];
    if (r.missed) parts.push(i18n.format("ROLLLESSONS.coach.missed", { n: r.missed, turns: r.turns, names: r.options.join(", ") }));
    if (r.heroicHeld) parts.push(i18n.localize("ROLLLESSONS.coach.held"));
    return `<li><strong>${esc(r.name)}</strong>: ${esc(parts.join(" "))}</li>`;
  }).join("");
  return `<div class="rl-coach"><p><strong>${esc(i18n.localize("ROLLLESSONS.coach.title"))}</strong></p><ul>${items}</ul></div>`;
}

/** Drop a combat's record (the self-test uses this so its combat posts nothing when removed). */
export function forget(combatId) {
  open.delete(combatId);
  done.delete(combatId);
}

/** A combat a usedtp self-test made (on its sandbox scene): its end posts no summary (1.18.1). */
export function isTestCombat(combat) {
  try {
    return !!(game.modules?.get("usedtp-logger")?.api ?? globalThis.UsedtpLogger)?.selfTest?.isSandbox?.(combat);
  } catch (err) { return false; }
}

/**
 * deleteCombat: one GM whispers the summary to the GMs. Every client drops the record. A self-test combat posts
 * nothing: its turns are still recorded while it runs, so the Roll Lessons self-test can check them.
 */
export async function onCombatEnd(combat) {
  if (!combat) return;
  const rows = rowsFor(combat.id);
  forget(combat.id);
  if (!cfg.enabled || !cfg.coachSummary || isTestCombat(combat)) return;
  const gm = game.users?.activeGM;
  if (gm ? !gm.isSelf : !game.user?.isGM) return;
  const content = summaryHtml(rows);
  if (!content) return;
  try {
    const whisper = values(game.users).filter(u => u.isGM).map(u => u.id);
    await ChatMessage.create({ content, whisper, speaker: { alias: game.i18n.localize("ROLLLESSONS.coach.speaker") } });
  } catch (err) { log().error("coach: summary card", err, { combat: combat.id }); }
}

// Save and check notes: why this ability, how the DC was built, the result, and what the spell says.
import { cfg } from "../settings.mjs";
import { canSeeChallenge, canSeeCreature } from "../visibility.mjs";
import { signed } from "../util.mjs";
import { t, doc, abilityLabel, note } from "./parts.mjs";

/** The spell or ability a save is against, when the message names one. */
export function saveSource(message, kind) {
  if (!["save", "concentration"].includes(kind)) return null;
  const activity = doc(message?.system?.activity?.uuid);
  if (!activity) return null;
  const cast = game.messages?.get(message?.system?.origin);
  return { activity: activity.uuid, item: activity.item?.uuid, name: activity.item?.name ?? activity.name, castAt: cast?.timestamp };
}

/**
 * Plain text of an item description, with enricher links reduced to their labels. Not text.mjs plainText:
 * this one decodes every HTML entity through the DOM and keeps paragraph breaks as spaces, and the save
 * sentences players read depend on that, so the two stay separate.
 */
function descriptionText(html) {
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
  const text = descriptionText(item?.system?.description?.value);
  if (!text) return [];
  return text.split(/(?<=[.!?])\s+/)
    .filter(s => /saving throw|failed save|successful save|on a failure|on a success|succeed|fail|half as much/i.test(s))
    .slice(0, 3);
}

/**
 * What the save result means for the creature that rolled: half damage, no effect, or the effect happens.
 * Read from the spell or ability text; "half as much damage" marks a save that still takes half.
 */
function saveConsequence(ok, item, who) {
  const text = descriptionText(item?.system?.description?.value);
  const name = item?.name ?? "";
  if (ok && /half as much damage|half damage/i.test(text)) return game.i18n.format("ROLLLESSONS.panel.saveHalf", { who, item: name });
  return game.i18n.format(ok ? "ROLLLESSONS.panel.saveResisted" : "ROLLLESSONS.panel.saveTakesEffect", { who, item: name });
}

/**
 * How the DC was set: "8 + modifier + Proficiency Bonus" when those add up and the player may see the caster,
 * else the item's fixed DC. Null when neither applies.
 */
function dcLine(activity, dc) {
  const caster = activity.actor;
  const item = activity.item;
  const calc = activity.save?.dc?.calculation;
  const abilityId = calc === "spellcasting" ? (item?.system?.ability || caster?.system?.attributes?.spellcasting) : (calc && caster?.system?.abilities?.[calc] ? calc : null);
  const m = abilityId ? caster?.system?.abilities?.[abilityId]?.mod : null;
  const p = caster?.system?.attributes?.prof;
  if (typeof m === "number" && typeof p === "number" && 8 + m + p === dc && canSeeCreature(caster)) {
    return game.i18n.format("ROLLLESSONS.panel.dcBuilt", { dc, caster: caster.name, ability: abilityLabel(abilityId), mod: signed(m), prof: signed(p) });
  }
  return item ? game.i18n.format("ROLLLESSONS.panel.dcSet", { dc, item: item.name }) : null;
}

/** Save against a spell or ability: how the DC was built, the result, and what it means. */
export function saveNotes(message, roll, body, L) {
  const dc = roll.options?.target;
  if (typeof dc !== "number") return false;
  // dnd5e's Challenge Visibility hides the DC and the success or failure; the panel then says nothing about either.
  if (!canSeeChallenge(message)) return hiddenSaveNotes(message, body, L);
  const activity = doc(message?.system?.activity?.uuid);
  const lines = [];
  const isSave = ["save", "concentration"].includes(L?.k);
  const who = message?.speaker?.alias ?? "";
  if (activity && isSave) {
    const item = activity.item;
    const ability = abilityLabel(L?.c?.a ?? activity.save?.ability?.first?.());
    if (ability && item) lines.push(game.i18n.format("ROLLLESSONS.panel.saveWhyAbility", { item: item.name, ability }));
    if (cfg.detail === "beginner") lines.push(t("panel.saveWhat"));
    const dcText = dcLine(activity, dc);
    if (dcText) lines.push(dcText);
    const ok = roll.isSuccess ?? roll.total >= dc;
    lines.push(`${game.i18n.format(ok ? "ROLLLESSONS.panel.saveSucceeded" : "ROLLLESSONS.panel.saveFailed", { total: roll.total, dc })} ${saveConsequence(ok, item, who)}`);
    const said = saveOutcomeText(item);
    if (said.length) lines.push(`${game.i18n.format("ROLLLESSONS.panel.spellSays", { item: item?.name ?? "" })} ${said.join(" ")}`);
    body.append(note(`${t("panel.saveAgainst")} ${item?.name ?? ""}`.trim(), lines));
    return true;
  }
  if (activity) {
    const item = activity.item;
    const dcText = dcLine(activity, dc);
    if (dcText) lines.push(dcText);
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
  const activity = doc(message?.system?.activity?.uuid);
  const item = activity?.item;
  const lines = [];
  const ability = abilityLabel(L?.c?.a ?? activity?.save?.ability?.first?.());
  if (ability && item) lines.push(game.i18n.format("ROLLLESSONS.panel.saveWhyAbility", { item: item.name, ability }));
  if (cfg.detail === "beginner") lines.push(t("panel.saveWhat"));
  if (lines.length) body.append(note(`${t("panel.saveAgainst")} ${item?.name ?? ""}`.trim(), lines));
  return true;
}

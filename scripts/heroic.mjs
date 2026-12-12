// Heroic Inspiration reminder: one line on the card, outside the breakdown, after a failed D20 Test by a
// character who has Heroic Inspiration. 2024 PHB, Rules Glossary, Heroic Inspiration: a player character who
// has it can expend it to reroll any die immediately after rolling it, and must use the new roll.
import { cfg } from "./settings.mjs";
import { canSeeChallenge, attackVisibility } from "./visibility.mjs";
import { targetActor, targetAC } from "./panel/attack.mjs";
import { trustedSpeaker } from "./trust.mjs";
import { el } from "./panel/parts.mjs";

/** "Immediately after rolling": a card older than this, for example after a reload, gets no reminder. */
export const FRESH_MS = 2 * 60 * 1000;

/** D20 Tests (ability checks, saving throws, attack rolls). Initiative has no success or failure. */
const TESTS = new Set(["attack", "save", "concentration", "death", "check", "skill", "tool", "d20"]);

/**
 * Whether this user can see that the roll failed: true (failed), false (succeeded) or null (cannot tell, or
 * may not be told). Never reveals a DC or Armor Class the user may not see: hidden means null.
 */
export function failedTest(message, roll, L) {
  if (!TESTS.has(L?.k)) return null;
  if (L.k === "attack") return missedAll(message, roll);
  const target = roll?.options?.target;
  if (typeof target !== "number" || !canSeeChallenge(message)) return null;
  return !(roll.isSuccess ?? roll.total >= target);
}

/** An attack misses only when this user can see a miss against every target. */
function missedAll(message, roll) {
  const targets = message?.system?.targets ?? [];
  if (!targets.length) return null;
  const natural = roll?.dice?.[0]?.total;
  for (const tg of targets) {
    if (!attackVisibility(targetActor(tg)).result) return null;
    if (natural === 20 || roll.isCritical) return false;
    if (natural === 1 || roll.isFumble) continue;
    const ac = targetAC(tg);
    if (typeof ac !== "number") return null;
    if (roll.total >= ac) return false;
  }
  return true;
}

/** The line, or null when it does not apply to this roll for this user. */
export function heroicLine(message, roll, L, now = Date.now()) {
  if (!cfg.heroicReminder) return null;
  const actor = trustedSpeaker(message);
  if (actor?.type !== "character" || actor.system?.attributes?.inspiration !== true) return null;
  if (!game.user?.isGM && !actor.isOwner) return null;
  const at = message?.timestamp;
  if (typeof at !== "number" || now - at > FRESH_MS || now < at - FRESH_MS) return null;
  if (failedTest(message, roll, L) !== true) return null;

  const die = roll.dice?.[0];
  const mod = typeof die?.total === "number" && typeof roll.total === "number" ? roll.total - die.total : null;
  const mode = roll.options?.advantageMode ?? 0;
  const howKey = mode === 1 ? "howAdvantage" : mode === -1 ? "howDisadvantage" : "how";
  const node = el("div", "rl-heroic");
  node.append(el("div", "rl-heroic-title", game.i18n.localize("ROLLLESSONS.heroic.title")));
  if (cfg.detail === "beginner") {
    node.append(el("div", "rl-heroic-text", game.i18n.format("ROLLLESSONS.heroic.text", { who: message?.speaker?.alias || actor.name })));
  }
  if (mod !== null) {
    const sign = game.i18n.format(`ROLLLESSONS.heroic.${mod < 0 ? "subtract" : "add"}`, { n: Math.abs(mod) });
    node.append(el("div", "rl-heroic-how", game.i18n.format(`ROLLLESSONS.heroic.${howKey}`, { mod: sign })));
  }
  return node;
}

/** Add the line after each failed roll on a rendered card. Once per card render. */
export function injectHeroic(message, html) {
  if (!cfg.heroicReminder || !message?.isRoll) return;
  if (html.querySelector(".rl-heroic")) return;
  const anchors = html.querySelectorAll(".dice-roll");
  message.rolls?.forEach((roll, i) => {
    const L = roll.options?.rollLessons;
    if (L?.v !== 2) return;
    const line = heroicLine(message, roll, L);
    if (!line) return;
    const anchor = anchors[i];
    if (anchor) anchor.after(line);
    else (html.querySelector(".message-content") ?? html).append(line);
  });
}

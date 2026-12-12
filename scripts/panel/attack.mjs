// Attack notes: hit or miss against each target's Armor Class, and the True Strike reminder row.
import { cfg } from "../settings.mjs";
import { trueStrikeLesson } from "../truestrike.mjs";
import { attackVisibility } from "../visibility.mjs";
import { t, doc, row, note } from "./parts.mjs";

export function targetActor(t) {
  return doc(t?.actor) ?? doc(t?.token)?.actor ?? null;
}

/** Armor Class of a target: the one stored on the card, else the creature's own. */
export function targetAC(tg) {
  const ac = tg.ac;
  return typeof ac !== "number" || ac >= 99 ? targetActor(tg)?.system?.attributes?.ac?.value : ac;
}

/** True Strike reminder row. Its value is not a number, so it never changes what the rows add up to. */
export function trueStrikeRow(message, roll, body, L) {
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
export function attackNotes(message, roll, body) {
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

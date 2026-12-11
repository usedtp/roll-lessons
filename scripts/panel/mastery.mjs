// Weapon Mastery note: the property's rule, and whether a feature grants it.
import { RuleBook } from "../rules.mjs";
import { t, doc, note, fixLine } from "./parts.mjs";

/** Weapon Mastery shown on the attack card: the property's rule, and whether a feature grants it. */
export function masteryNote(message, L, body) {
  const id = message?.system?.mastery;
  if (!id || !["attack", "damage"].includes(L.k)) return;
  const d = RuleBook.describe(`mastery.${id}`, {});
  const actor = doc(message?.system?.activity?.uuid)?.actor ?? null;
  const lines = [];
  if (d?.text) lines.push(d.text);
  if (actor) {
    const from = (actor.items ?? []).filter(i => /^Weapon Master(y)?$/i.test(i.name)).map(i => i.name);
    if (from.length) lines.push(game.i18n.format("ROLLLESSONS.panel.masteryFrom", { names: from.join(", ") }));
    else {
      lines.push({ warn: true, text: game.i18n.format("ROLLLESSONS.panel.masteryNoFeature", { name: actor.name }) });
      lines.push(fixLine("mastery", { name: actor.name, weapon: doc(message?.system?.activity?.uuid)?.item?.name ?? t("fix.thisWeapon") }));
    }
  }
  body.append(note(`${t("panel.mastery")}: ${d?.title ?? id}`, lines));
}

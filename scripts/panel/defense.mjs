// Damage notes: Resistance, Immunity and Vulnerability of each target, with the effect behind each.
import { RuleBook } from "../rules.mjs";
import { cfg } from "../settings.mjs";
import { canSeeCreature } from "../visibility.mjs";
import { t, note } from "./parts.mjs";
import { targetActor } from "./attack.mjs";

/** Resistance, Immunity and Vulnerability of each target to this damage. */
export function defenseNotes(message, roll, body) {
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

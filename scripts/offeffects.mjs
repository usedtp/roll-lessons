import { cfg } from "./settings.mjs";
import { log } from "./diag.mjs";
import { trustedEffect, actorOf } from "./trust.mjs";

/*
 * An effect that is turned off but would have changed a roll just made (Rage turned off).
 * Roll Lessons finds these while building the breakdown; the GM to-do bar that shows them lives in Table Check
 * (since Roll Lessons 1.8.0). Without Table Check active, nothing is shown.
 */

const fmt = (key, data) => game.i18n.format(`ROLLLESSONS.todo.${key}`, data);
const loc = key => game.i18n.localize(`ROLLLESSONS.todo.${key}`);

const todoApi = () => game.modules.get("table-check")?.active ? game.modules.get("table-check").api?.todo : null;

/**
 * The message names effects that are off; the GM's client checks each against the documents before offering
 * to turn it on: it must sit on the message's speaker, whose owner wrote the message, and be off now.
 * Every label uses the effect's own name, never text from the message.
 */
export function watchOff(message) {
  if (!game.user?.isGM || !cfg.enabled) return;
  if ((game.users?.activeGM?.id ?? game.user.id) !== game.user.id) return;
  const todo = todoApi();
  if (!todo?.add) return;
  try {
    for (const roll of message.rolls ?? []) {
      for (const o of roll.options?.rollLessons?.off ?? []) {
        const effect = trustedEffect(message, o?.u);
        if (!effect || !isOff(effect)) continue;
        const name = effect.name;
        const uuid = effect.uuid;
        todo.add({
          id: `rl-off-${uuid}`,
          message: message.id,
          actors: actorOf(effect)?.uuid ? [actorOf(effect).uuid] : [],
          lines: [fmt("offEffect", { name, who: actorOf(effect)?.name ?? "" }), loc("offWhy")],
          actions: [{ label: fmt("turnOn", { name }), run: () => effect.update({ disabled: false, "duration.expired": false }) }],
          check: () => isOff(fromUuidSync(uuid, { strict: false }))
        });
      }
    }
  } catch (err) {
    log().error("effect-off check failed", err, { messageId: message?.id });
  }
}

/** Turned off or expired. A suppressed effect (its item unequipped) is not something to turn on. */
function isOff(effect) {
  if (!effect) return false;
  if (effect.isSuppressed && !effect.disabled) return false;
  return !!effect.disabled || effect.duration?.expired === true;
}

import { cfg } from "./settings.mjs";
import { log } from "./diag.mjs";

/*
 * An effect that is turned off but would have changed a roll just made (Rage turned off).
 * Roll Lessons finds these while building the breakdown; the GM to-do bar that shows them lives in Table Check
 * (since Roll Lessons 1.8.0). Without Table Check active, nothing is shown.
 */

const fmt = (key, data) => game.i18n.format(`ROLLLESSONS.todo.${key}`, data);
const loc = key => game.i18n.localize(`ROLLLESSONS.todo.${key}`);

function docFrom(uuid) {
  if (!uuid) return null;
  try { return fromUuidSync(uuid, { strict: false }) ?? null; } catch (err) { return null; }
}

const todoApi = () => game.modules.get("table-check")?.active ? game.modules.get("table-check").api?.todo : null;

export function watchOff(message) {
  if (!game.user?.isGM || !cfg.enabled) return;
  if ((game.users?.activeGM?.id ?? game.user.id) !== game.user.id) return;
  const todo = todoApi();
  if (!todo?.add) return;
  try {
    for (const roll of message.rolls ?? []) {
      for (const o of roll.options?.rollLessons?.off ?? []) {
        const effect = docFrom(o.u);
        if (!effect || o.why === "suppressed") continue;
        todo.add({
          id: `rl-off-${o.u}`,
          message: message.id,
          actors: effect.parent?.uuid ? [effect.parent.uuid] : [],
          lines: [fmt("offEffect", { name: o.n, who: effect.parent?.name ?? message.speaker?.alias ?? "" }), loc("offWhy")],
          actions: [{ label: fmt("turnOn", { name: o.n }), run: () => effect.update({ disabled: false, "duration.expired": false }) }],
          check: () => !!docFrom(o.u)?.disabled
        });
      }
    }
  } catch (err) {
    log().error("effect-off check failed", err, { messageId: message?.id });
  }
}

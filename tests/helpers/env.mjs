// Foundry globals for roll-lessons Node tests: the shared usedtp test kit v2 (usedtp-logger/test-kit, installWorld)
// plus what only this module needs: rules.json over fetch, an empty `document`, and dnd5e activities by uuid.
// Set it up once per test file, before importing scripts: modules register hooks on the globals that exist at import time.
// Each KIT-GAP line is something the kit does not model yet; move it into the kit, then drop it here.
import fs from "node:fs";
import { installWorld, ActiveEffect } from "usedtp-logger/test-kit";

const RULES = new URL("../../data/rules.json", import.meta.url);
const LANG = new URL("../../lang/en.json", import.meta.url);

/**
 * @param {object} [o]
 * @param {Array} [o.users] default gm (GM), p1 and p2 (players)
 * @param {string} [o.me] game.user id, default gm
 * @param {Record<string, any>} [o.settings] preset values, keyed "roll-lessons.key"
 * @param {Record<string, object>} [o.modules] extra module entries
 */
export function setup(o = {}) {
  const env = installWorld({
    users: o.users ?? [{ id: "gm", name: "GM", isGM: true, active: true }, { id: "p1", name: "Player 1" }, { id: "p2", name: "Player 2" }],
    me: o.me ?? "gm",
    settings: o.settings,
    modules: { "roll-lessons": { id: "roll-lessons", active: true, version: "test" }, ...o.modules }
  });

  // KIT-GAP: foundry.utils.getRoute.
  foundry.utils.getRoute = p => `/${p}`;
  // KIT-GAP: Roll.replaceFormulaData and Roll.safeEval (text.mjs resolves effect formulas with them).
  Roll.replaceFormulaData = (f, data) => String(f).replace(/@([\w.-]+)/g, (_, p) => String(foundry.utils.getProperty(data, p) ?? 0));
  Roll.safeEval = f => Function("max", "min", "floor", "ceil", `return (${f})`)(Math.max, Math.min, Math.floor, Math.ceil);
  // KIT-GAP: the kit's Roll cannot evaluate max(), min(), floor() or ceil(); Foundry's can. Dice-free formulas
  // with them are evaluated here instead.
  const kitEvaluate = Roll.prototype.evaluateSync;
  Roll.prototype.evaluateSync = function (...args) {
    if (/\b(max|min|floor|ceil)\(/.test(this.formula) && !/\d*d\d+/i.test(this.formula)) {
      this._total = Roll.safeEval(this.formula);
      this._evaluated = true;
      return this;
    }
    return kitEvaluate.apply(this, args);
  };
  // KIT-GAP: dnd5e's roll classes. dnd5e 6 sets CONFIG.Dice.BasicRoll and makes it CONFIG.Dice.rolls[0], so a
  // roll typed in chat (Roll.create) is a BasicRoll, not a Roll; D20Roll and DamageRoll are dnd5e's own rolls.
  class BasicRoll extends Roll {}
  class D20Roll extends BasicRoll {}
  class DamageRoll extends BasicRoll {}
  Object.assign(CONFIG.Dice, { BasicRoll, D20Roll, DamageRoll, rolls: [BasicRoll, D20Roll, DamageRoll] });
  // KIT-GAP: ChatMessage.getSpeakerActor (trust.mjs finds a message's speaker with it).
  ChatMessage.getSpeakerActor = speaker => (speaker?.actor ? game.actors.get(speaker.actor) ?? null : null);

  // dnd5e activities are not Foundry documents: tests register them here and fromUuid finds them.
  // KIT-GAP: dnd5e Activity uuids (<item uuid>.Activity.<id>).
  const uuids = new Map();
  env.uuids = uuids;
  const kitFromUuidSync = globalThis.fromUuidSync;
  globalThis.fromUuidSync = (uuid, opts) => uuids.get(uuid) ?? kitFromUuidSync(uuid, opts);
  globalThis.fromUuid = async uuid => globalThis.fromUuidSync(uuid);

  // KIT-GAP: foundry.applications.api.DialogV2. prompt() records the dialog and answers with env.dialogAnswer(dialog).
  env.dialogs = [];
  env.dialogAnswer = () => null;
  foundry.applications.api = { DialogV2: { prompt: async o => { env.dialogs.push(o); return env.dialogAnswer(o); } } };

  globalThis.fetch = async () => ({ ok: true, status: 200, json: async () => JSON.parse(fs.readFileSync(RULES, "utf8")) });
  // No DOM in Node: a page with no panels. Tests that build panels replace this.
  globalThis.document ??= { querySelectorAll: () => [], styleSheets: [] };

  // The kit builds actors, items and messages. Defaults here match what these tests always used.
  const kitActor = env.actor;
  /** An actor that players in `owners` own. Effects: [{ name, disabled?, changes? }]. Items: [{ name, type, system }]. */
  env.actor = ({ name = "Actor", ...data } = {}) => kitActor({ name, ...data });
  const kitItem = env.item;
  /** An embedded item on an actor; it shares the actor's ownership. */
  env.item = (actor, { name = "Item", type = "weapon", ...data } = {}) => kitItem(actor, { name, type, ...data });
  /** An active effect on an actor or item; it shares its parent's ownership. KIT-GAP: no env.effect builder. */
  env.effect = (parent, { name = "Effect", disabled = false, changes = [], ...data } = {}) => {
    const e = new ActiveEffect({ name, disabled, changes, description: "", duration: {}, ...data }, { parent });
    e._id ??= foundry.utils.randomID();
    parent.effects.set(e.id, e);
    return e;
  };
  const kitMessage = env.message;
  /** A chat message authored by `author` (a user id), spoken by `actor`, carrying `rolls`. */
  env.message = ({ author = game.user.id, actor = null, rolls = [], whisper = [], ...data } = {}) =>
    kitMessage({ author, rolls, whisper, speaker: actor ? { actor: actor.id, alias: actor.name } : {}, ...data });

  // KIT-GAP: no way to switch game.user for a test. The kit itself swaps it the same way around a query handler.
  /** Make `id` the current user. */
  env.as = id => { game.user = game.users.get(id); return game.user; };

  /** Real strings from lang/en.json, with {placeholders} filled, instead of the kit's bare keys. */
  env.useLang = () => {
    const lang = JSON.parse(fs.readFileSync(LANG, "utf8"));
    const look = k => k.split(".").reduce((o, p) => o?.[p], lang) ?? k;
    game.i18n.localize = look;
    game.i18n.format = (k, d = {}) => String(look(k)).replace(/\{(\w+)\}/g, (_, n) => d[n] ?? `{${n}}`);
  };
  return env;
}

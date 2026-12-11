// Foundry globals for roll-lessons Node tests: the shared usedtp test kit (usedtp-logger/test-kit) plus what this
// module touches: actors with items and effects, fromUuidSync, chat messages and rules.json over fetch.
// Set it up once per test file, before importing scripts: modules register hooks on the globals that exist at import time.
import fs from "node:fs";
import { installFoundry, OWNERSHIP } from "usedtp-logger/test-kit";

/** A Map with the Foundry Collection calls the module uses. */
export class Coll extends Map {
  find(fn) { for (const v of this.values()) if (fn(v)) return v; return undefined; }
  filter(fn) { return [...this.values()].filter(fn); }
  some(fn) { return [...this.values()].some(fn); }
  map(fn) { return [...this.values()].map(fn); }
  get contents() { return [...this.values()]; }
  [Symbol.iterator]() { return this.values(); }
}

const RULES = new URL("../../data/rules.json", import.meta.url);

/**
 * @param {object} [o]
 * @param {Array} [o.users] default gm (GM), p1 and p2 (players)
 * @param {string} [o.me] game.user id, default gm
 * @param {Record<string, any>} [o.settings] preset values, keyed "roll-lessons.key"
 * @param {Record<string, object>} [o.modules] extra module entries
 */
export function setup(o = {}) {
  const env = installFoundry({
    users: o.users ?? [{ id: "gm", name: "GM", isGM: true }, { id: "p1", name: "Player 1" }, { id: "p2", name: "Player 2" }],
    me: o.me ?? "gm",
    settings: o.settings,
    modules: { "roll-lessons": { id: "roll-lessons", active: true, version: "test" }, ...o.modules }
  });
  const { doc } = env;
  const uuids = new Map();
  env.uuids = uuids;
  env.actors = new Coll();
  env.messages = [];

  foundry.utils.getRoute = p => `/${p}`;
  globalThis.fromUuidSync = (uuid, opts) => {
    if (!uuids.has(uuid) && opts?.strict !== false) return null;
    return uuids.get(uuid) ?? null;
  };
  globalThis.fromUuid = async uuid => uuids.get(uuid) ?? null;
  globalThis.fetch = async () => ({ ok: true, status: 200, json: async () => JSON.parse(fs.readFileSync(RULES, "utf8")) });
  game.actors = env.actors;
  // No DOM in Node: a page with no panels. Tests that build panels replace this.
  globalThis.document ??= { querySelectorAll: () => [], styleSheets: [] };

  /** An actor that players in `owners` own. Effects: [{ name, disabled?, changes? }]. Items: [{ name, type, system }]. */
  env.actor = ({ id, name = "Actor", type = "character", owners = [], items = [], effects = [], system = {} } = {}) => {
    const ownership = { default: OWNERSHIP.NONE };
    for (const u of owners) ownership[u] = OWNERSHIP.OWNER;
    const a = doc({ ...(id ? { id } : {}), name, type, system }, { ownership });
    a.documentName = "Actor";
    a.uuid = `Actor.${a.id}`;
    a.items = new Coll();
    a.effects = new Coll();
    uuids.set(a.uuid, a);
    env.actors.set(a.id, a);
    for (const i of items) env.item(a, i);
    for (const e of effects) env.effect(a, e);
    return a;
  };

  /** An embedded item on an actor; it shares the actor's ownership. */
  env.item = (actor, { id, name = "Item", type = "weapon", system = {} } = {}) => {
    const i = doc({ ...(id ? { id } : {}), name, type, system }, { ownership: actor.ownership });
    i.documentName = "Item";
    i.parent = actor;
    i.actor = actor;
    i.uuid = `${actor.uuid}.Item.${i.id}`;
    i.effects = new Coll();
    actor.items.set(i.id, i);
    uuids.set(i.uuid, i);
    return i;
  };

  /** An active effect on an actor or item; it shares its parent's ownership. */
  env.effect = (parent, { id, name = "Effect", disabled = false, changes = [], flags = {}, description = "", duration = {} } = {}) => {
    const e = doc({ ...(id ? { id } : {}), name, disabled, changes, flags, description, duration }, { ownership: parent.ownership });
    e.documentName = "ActiveEffect";
    e.parent = parent;
    e.uuid = `${parent.uuid}.ActiveEffect.${e.id}`;
    parent.effects.set(e.id, e);
    uuids.set(e.uuid, e);
    return e;
  };

  /** A chat message authored by `author` (a user id), spoken by `actor`, carrying `rolls`. */
  env.message = ({ author = game.user.id, actor = null, rolls = [], whisper = [] } = {}) => {
    const m = doc({ rolls, whisper }, { author: game.users.get(author) });
    m.speaker = actor ? { actor: actor.id, alias: actor.name } : {};
    m.speakerActor = actor;
    m.isRoll = rolls.length > 0;
    env.messages.push(m);
    return m;
  };

  // usedtp Logger 1.9.0+: scripts/diag.mjs calls UsedtpLogger.forModule. The kit's logger has no unclear(), so add it.
  globalThis.UsedtpLogger = {
    forModule: id => ({
      ...game.modules.get("usedtp-logger").api.get(id),
      unclear: (key, msg, data) => { env.logged.push({ module: id, level: "unclear", key, msg, data }); return "logged"; },
      trace: () => []
    })
  };
  return env;
}

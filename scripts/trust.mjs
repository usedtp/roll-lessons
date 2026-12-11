/*
 * GM-side checks for the roll data a chat message carries. Roll options are written by the roller's client,
 * so a player can hand-write them. Before the GM's client writes to a document a message names, it re-derives
 * everything from the documents: the effect must belong to the message's speaker, and the message's author
 * must own that speaker.
 */

function docFrom(uuid) {
  if (!uuid) return null;
  try { return fromUuidSync(uuid, { strict: false }) ?? null; } catch (err) { return null; }
}

const sameDoc = (a, b) => !!a && !!b && (a === b || (!!a.uuid && a.uuid === b.uuid));

/** The actor an effect sits on: its parent actor, or the actor that owns its parent item. */
export function actorOf(effect) {
  const p = effect?.parent;
  if (!p) return null;
  return p.documentName === "Item" ? (p.actor ?? p.parent ?? null) : p;
}

/** The message's speaker actor, only when the message's author owns it. */
export function trustedSpeaker(message) {
  let actor = null;
  try { actor = message?.speakerActor ?? ChatMessage.getSpeakerActor?.(message?.speaker) ?? null; } catch (err) { actor = null; }
  const author = message?.author;
  if (!actor || !author || typeof actor.testUserPermission !== "function") return null;
  return actor.testUserPermission(author, "OWNER") ? actor : null;
}

/** The effect a message names, only when it sits on the message's trusted speaker. */
export function trustedEffect(message, uuid) {
  const actor = trustedSpeaker(message);
  if (!actor) return null;
  const effect = docFrom(uuid);
  if (!effect || effect.documentName && effect.documentName !== "ActiveEffect") return null;
  return sameDoc(actorOf(effect), actor) ? effect : null;
}

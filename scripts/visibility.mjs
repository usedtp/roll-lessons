/*
 * What a player may see about other creatures, following dnd5e's own visibility settings
 * (dnd5e 6.0.6: attackRollVisibility in data/chat-message/attack-message-data.mjs, challengeVisibility in
 * documents/chat-message.mjs shouldDisplayChallenge). A GM sees everything. A player also sees what is on a
 * creature they can observe (their own or a shared one). Anything unreadable counts as hidden.
 */

function dnd5eSetting(key, fallback) {
  try { return game.settings.get("dnd5e", key) ?? fallback; } catch (err) { return fallback; }
}

const observes = actor => {
  try { return !!actor?.testUserPermission?.(game.user, "OBSERVER"); } catch (err) { return false; }
};

/** Whether this user may see the target number (DC) and success or failure of a roll message. */
export function canSeeChallenge(message) {
  if (game.user?.isGM) return true;
  if (typeof message?.shouldDisplayChallenge === "boolean") return message.shouldDisplayChallenge;
  const author = message?.author;
  if (author && author.id === game.user?.id) return true;
  switch (dnd5eSetting("challengeVisibility", "none")) {
    case "all": return true;
    case "player": return !!author && !author.isGM;
    default: return false;
  }
}

/** For one attack target: may this user see the hit or miss (result), and its Armor Class (ac)? */
export function attackVisibility(actor) {
  if (game.user?.isGM || observes(actor)) return { result: true, ac: true };
  const v = dnd5eSetting("attackRollVisibility", "none");
  return { result: v !== "none", ac: v === "all" };
}

/** Whether this user may see a creature's own numbers and traits (resistances, ability modifiers). */
export function canSeeCreature(actor) {
  return !!game.user?.isGM || observes(actor);
}

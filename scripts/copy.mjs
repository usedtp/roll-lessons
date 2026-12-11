/*
 * Which loaded copy of Roll Lessons acts. Normally only the installed copy is loaded. A usedtp Logger dry run
 * loads a branch copy next to it: while the dry run runs only the branch copy acts, and afterwards only the
 * installed copy does again. Every hook goes through onHook, so two copies never both act.
 * Copies before 1.15.0 do not check this: dry-run a branch only in a world that runs 1.15.0 or newer.
 */

const me = Symbol("roll-lessons copy");
let dryRunCopy = false;

/** Listener functions this copy added, by hook name. The self-test checks each hook has exactly one. */
export const ownListeners = new Map();

/** Does this copy act right now? */
export function acting() {
  const active = globalThis.rollLessonsDryRun;
  return active ? active === me : !dryRunCopy;
}

/** Make this copy the acting one until the returned function is called. */
export function startDryRun() {
  if (globalThis.rollLessonsDryRun && globalThis.rollLessonsDryRun !== me) throw new Error("another Roll Lessons dry run is running");
  dryRunCopy = true;
  globalThis.rollLessonsDryRun = me;
  return () => { if (globalThis.rollLessonsDryRun === me) delete globalThis.rollLessonsDryRun; };
}

/** Hooks.on, but the handler runs only while this copy acts. */
export function onHook(name, fn) {
  const wrapped = (...args) => (acting() ? fn(...args) : undefined);
  if (!ownListeners.has(name)) ownListeners.set(name, new Set());
  ownListeners.get(name).add(wrapped);
  return Hooks.on(name, wrapped);
}

// Small helpers shared by several files. Keep this file free of imports so any file can use it.

/** A number with its sign: 3 -> "+3", -1 -> "-1". */
export const signed = n => (n >= 0 ? `+${n}` : `${n}`);

/**
 * The document a UUID points to, or null. Never throws. `strict: false` (the default) also returns an
 * unloaded compendium entry's index data; the panel passes strict: true, as it always did, to get null instead.
 */
export function docFrom(uuid, { strict = false } = {}) {
  if (!uuid) return null;
  try { return fromUuidSync(uuid, strict ? undefined : { strict: false }) ?? null; } catch (err) { return null; }
}

import { cfg, MODULE_ID } from "./settings.mjs";
import { log } from "./diag.mjs";

/*
 * Roll log in Data/roll-lessons-logs/, written by the active GM's browser only.
 * 1.5.0: each write is a new batch file, roll-lessons-logs/YYYY-MM-DD/HHMMSS-<n>-<id>.json (UTC),
 * so nothing is re-read or capped. Daily files from 1.4.0 and earlier (YYYY-MM-DD.json) are still read.
 * Write failures go to usedtp Logger. Reports and panel issues go to usedtp Logger, not to this log.
 * Browsers cannot delete files through Foundry, so old logs are removed by hand from the Data folder.
 * 1.13.0: a failed write is retried with longer waits (one error per run of failures), the queue is capped,
 * the queue is written when the page closes, and reads run 8 at a time and can skip days before `since`.
 */

export const LOG_DIR = "roll-lessons-logs";
const FLUSH_MS = 30000;
const MAX_BACKOFF_MS = 30 * 60000;
const MAX_QUEUE = 5000;
const READ_PARALLEL = 8;
let queue = [];
let timer = null;
let failures = 0;
const madeDirs = new Set();
let seq = 0;

export const isWriter = () => !!game.user?.isGM && (game.users?.activeGM?.id ?? game.user.id) === game.user.id;

const FP = () => foundry.applications.apps.FilePicker.implementation ?? foundry.applications.apps.FilePicker;

/** Path of one batch file. Exported for tests. */
export function batchPath(date = new Date(), n = 0, id = "") {
  const iso = date.toISOString();
  const day = iso.slice(0, 10);
  const time = iso.slice(11, 19).replace(/:/g, "");
  return { dir: `${LOG_DIR}/${day}`, name: `${time}-${String(n).padStart(3, "0")}${id ? `-${id}` : ""}.json` };
}

/** Dice total with each die's sign: "1d20 + 3 - 1d4" counts the d4 as negative. */
export function signedDiceTotal(roll) {
  let sign = 1;
  let sum = 0;
  for (const term of roll?.terms ?? []) {
    if (typeof term.operator === "string") { sign = term.operator === "-" ? -1 : 1; continue; }
    if (term.faces !== undefined) sum += sign * (term.total ?? 0);
    sign = 1;
  }
  return sum;
}

const versions = () => ({ foundry: game.version, dnd5e: game.system?.version, rollLessons: game.modules?.get(MODULE_ID)?.version });

function summarize(message) {
  const entries = [];
  message.rolls?.forEach((roll, i) => {
    const L = roll.options?.rollLessons;
    if (L?.v !== 2) return;
    const numeric = L.i.filter(it => typeof it[1] === "number").reduce((a, it) => a + it[1], 0);
    const dice = signedDiceTotal(roll);
    const items = L.i.map(([key, value, extra, how, ex]) => (ex ? { key, value, extra, how, ex } : { key, value, extra, how }));
    const entry = {
      t: new Date().toISOString(),
      message: message.id,
      roll: i,
      author: message.author?.name,
      speaker: message.speaker?.alias,
      flavor: message.flavor,
      kind: L.k,
      formula: roll.formula,
      total: roll.total,
      parts: L.pp,
      items,
      // Items not labelled by dnd5e: v/c = rule match, s = sheet search, x = unmatched.
      review: items.filter(it => ["v", "c", "s", "x"].includes(it.how)).map(it => `${it.how}:${it.key}=${it.value}`),
      unaccounted: (roll.isCritical || roll.options?.isCritical) ? null : (roll.total ?? 0) - dice - numeric,
      versions: versions()
    };
    if (L.r) entry.reasons = L.r;
    if (message.flags?.[MODULE_ID]?.qa) entry.qa = true;
    entries.push(entry);
  });
  return entries;
}

function enqueue(entries) {
  queue.push(...entries);
  // A log that cannot be written keeps only the newest entries, so memory stays bounded.
  if (queue.length > MAX_QUEUE) queue.splice(0, queue.length - MAX_QUEUE);
  timer ??= setTimeout(flushLog, failures ? retryDelay() : FLUSH_MS);
}

/** 30 s, doubling after each failed write in a row, up to 30 minutes. */
const retryDelay = () => Math.min(FLUSH_MS * 2 ** failures, MAX_BACKOFF_MS);

/** Write what is queued when the page closes. Best effort: the browser may close before the upload ends. */
export function flushOnUnload() {
  globalThis.window?.addEventListener?.("beforeunload", () => { if (queue.length) flushLog(); });
}

export function logMessage(message) {
  if (!cfg.rollLog || !isWriter()) return;
  try {
    const entries = summarize(message);
    if (entries.length) enqueue(entries);
  } catch (err) {
    log().error("roll log entry failed", err, { messageId: message?.id });
  }
}

async function ensureDir(path) {
  if (madeDirs.has(path)) return;
  const parts = path.split("/");
  for (let i = 1; i <= parts.length; i++) {
    const p = parts.slice(0, i).join("/");
    if (madeDirs.has(p)) continue;
    let exists = false;
    try { await FP().browse("data", p); exists = true; } catch (err) { exists = false; }
    if (!exists) { try { await FP().createDirectory("data", p, {}); } catch (err) { /* made by another GM */ } }
    madeDirs.add(p);
  }
}

async function upload(dir, name, data) {
  await ensureDir(dir);
  const file = new File([JSON.stringify(data)], name, { type: "application/json" });
  return FP().upload("data", dir, file, {}, { notify: false });
}

export async function flushLog() {
  clearTimeout(timer);
  timer = null;
  if (!queue.length || !isWriter()) return 0;
  const pending = queue;
  queue = [];
  const { dir, name } = batchPath(new Date(), seq++, foundry.utils.randomID?.(4) ?? "");
  try {
    const res = await upload(dir, name, pending);
    if (res === false) throw new Error("upload refused");
    if (failures) log().info("roll log write works again", { after: failures });
    failures = 0;
    return pending.length;
  } catch (err) {
    failures++;
    // One error per run of failures, not one every retry.
    if (failures === 1) log().error("roll log write failed; retrying with longer waits", err, { dir, name, entries: pending.length });
    queue = pending.concat(queue);
    if (queue.length > MAX_QUEUE) queue.splice(0, queue.length - MAX_QUEUE);
    timer ??= setTimeout(flushLog, retryDelay());
    return 0;
  }
}

/* ---------- Reading (GM only: browsing the Data folder needs file access) ---------- */

async function browse(path) {
  try { return await FP().browse("data", path); } catch (err) { return { files: [], dirs: [] }; }
}

/** Day of a root entry: a day folder "…/2026-12-01" or an old daily file "…/2026-12-01.json". */
const dayOf = path => /(\d{4}-\d{2}-\d{2})(?:\.json)?$/.exec(String(path))?.[1];

/**
 * Every log file: daily files from older versions and batch files. With `since` (YYYY-MM-DD), day folders
 * and daily files from before that day are skipped without being listed.
 */
export async function listLogFiles({ since } = {}) {
  const keep = path => !since || (dayOf(path) ?? "9999") >= since;
  const root = await browse(LOG_DIR);
  const files = (root.files ?? []).filter(f => f.endsWith(".json") && keep(f));
  const dirs = (root.dirs ?? []).filter(keep);
  for (const subs of await mapLimit(dirs, READ_PARALLEL, d => browse(d))) {
    files.push(...(subs.files ?? []).filter(f => f.endsWith(".json")));
  }
  return files.sort();
}

/** fn over every item, at most `limit` at a time; results in input order. */
async function mapLimit(items, limit, fn) {
  const out = new Array(items.length);
  let next = 0;
  const worker = async () => { while (next < items.length) { const i = next++; out[i] = await fn(items[i]); } };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return out;
}

async function readJSON(path) {
  try {
    const res = await fetch(`${foundry.utils.getRoute(path)}?t=${Date.now()}`, { cache: "no-store" });
    return res.ok ? await res.json() : null;
  } catch (err) { return null; }
}

/** All log entries, oldest first. Each entry gets `_file`. `since` (YYYY-MM-DD) skips older days. */
export async function readAllLogs({ onlyReports = false, since } = {}) {
  const out = [];
  const paths = await listLogFiles({ since });
  const lists = await mapLimit(paths, READ_PARALLEL, readJSON);
  for (const [i, path] of paths.entries()) {
    const list = lists[i];
    if (!Array.isArray(list)) continue;
    for (const e of list) if (!onlyReports || e?.type === "report") out.push({ ...e, _file: path });
  }
  return out;
}

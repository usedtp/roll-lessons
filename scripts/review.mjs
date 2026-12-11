/*
 * Review of roll log entries: rolls the module itself flags (rows matched by rule value, combination or sheet
 * search, unmatched rows, totals that don't add up, effects with no rule sentence, timing warnings).
 * Error and Unclear reports live in usedtp Logger (from 1.6.0); report and panel-issue entries that older versions
 * wrote into the roll log are skipped. Pure function: runs in Foundry and Node.
 */

const FLAG_HOW = { v: "matched by rule value", c: "matched by combination", s: "found by sheet search", x: "unmatched" };
export function rollFlags(e) {
  const why = [];
  for (const it of e.items ?? []) {
    if (FLAG_HOW[it.how]) why.push(`${it.how}:${it.key}=${it.value}`);
    for (const ex of it.ex ?? []) {
      if (!ex.s) why.push(`no sentence: ${ex.n}`);
      for (const w of ex.w ?? []) if (w !== "once") why.push(`${w}: ${ex.n}`);
    }
  }
  for (const k of ["a", "d"]) for (const r of e.reasons?.[k] ?? []) if (r && typeof r === "object" && !r.s) why.push(`no sentence (${k === "a" ? "advantage" : "disadvantage"}): ${r.n}`);
  if (typeof e.unaccounted === "number" && e.unaccounted !== 0) why.push(`unaccounted ${e.unaccounted}`);
  return why;
}

/**
 * @param {object[]} entries  roll log entries. Entries with a type (old reports, panel issues) and entries marked qa
 *   (test bench rolls) are skipped.
 */
export function review(entries) {
  const flags = [];
  let rolls = 0;
  for (const e of entries ?? []) {
    if (!e || e.type || e.qa) continue;
    rolls++;
    const why = rollFlags(e);
    if (why.length) flags.push({ t: e.t, message: e.message, kind: e.kind, formula: e.formula, total: e.total, why });
  }
  const flagCauses = {};
  for (const f of flags) for (const w of f.why) {
    const k = `${f.kind} | ${w.replace(/=-?[\d.]+$/, "=N").replace(/unaccounted -?\d+/, "unaccounted N")}`;
    flagCauses[k] = (flagCauses[k] ?? 0) + 1;
  }
  return {
    counts: { rolls, flagged: flags.length },
    flagCauses: Object.entries(flagCauses).sort((a, b) => b[1] - a[1]),
    flags
  };
}

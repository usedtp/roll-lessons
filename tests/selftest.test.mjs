// RL-15: the live self-test must not change what players see while it runs: no world setting writes,
// no chat cards from spell casts, and every roll made with create: false.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

// selftest.mjs and its parts (selftest-*.mjs): the same rules hold for every part.
const dir = new URL("../scripts/", import.meta.url);
const src = fs.readdirSync(dir).filter(f => /^selftest(-[\w-]+)?\.mjs$/.test(f)).sort()
  .map(f => fs.readFileSync(new URL(f, dir), "utf8")).join("\n");

test("self-test writes no setting", () => {
  assert.doesNotMatch(src, /game\.settings\.set\(/);
});

test("self-test casts no activity (a cast posts a card for everyone)", () => {
  assert.doesNotMatch(src, /\.use\(/);
});

test("every roll in the self-test passes the no-message config", () => {
  const calls = src.match(/\.roll(AbilityCheck|Skill|ToolCheck|SavingThrow|Concentration|Attack|Damage)\(/g) ?? [];
  assert.ok(calls.length > 10, `found ${calls.length} roll calls`);
  for (const m of src.matchAll(/\.roll(AbilityCheck|Skill|ToolCheck|SavingThrow|Concentration|Attack|Damage)\(([^()]|\([^()]*\))*\)/g)) {
    assert.match(m[0], /,\s*D,\s*M\)$/, `roll without create: false: ${m[0]}`);
  }
});

test("self-test runs in features and has a dry-run entry", () => {
  assert.match(src, /export async function dryRunSetup\(/);
  const ids = [...src.matchAll(/t\.feature\("([^"]+)"/g)].map(m => m[1]);
  assert.deepEqual(ids, ["rules", "checks", "saves", "heroic", "typed", "coach", "attacks", "spells", "levels", "true-strike", "hooks"]);
  assert.doesNotMatch(src, /t\.waitFor\(/, "waitFor is deprecated in usedtp Logger; use t.until");
});

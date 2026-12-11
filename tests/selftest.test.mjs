// RL-15: the live self-test must not change what players see while it runs: no world setting writes,
// no chat cards from spell casts, and every roll made with create: false.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

const src = fs.readFileSync(new URL("../scripts/selftest.mjs", import.meta.url), "utf8");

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
  assert.deepEqual(ids, ["rules", "checks", "saves", "attacks", "spells", "true-strike", "hooks"]);
  assert.doesNotMatch(src, /t\.waitFor\(/, "waitFor is deprecated in usedtp Logger; use t.until");
});

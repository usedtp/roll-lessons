// The panel's "Target" note for a roll with a target number that no other note explains.
import { test } from "node:test";
import assert from "node:assert/strict";
import { setup } from "./helpers/env.mjs";
import { installDom, lines } from "./helpers/dom.mjs";

setup({ me: "p1", settings: { "dnd5e.challengeVisibility": "all" } });
installDom();
const { RuleBook } = await import("../scripts/rules.mjs");
const { buildBody } = await import("../scripts/render.mjs");
await RuleBook.load();

const msg = { id: "m1", author: game.users.get("p1"), speaker: { alias: "Hero" }, system: { targets: [] } };
const roll = { total: 7, dice: [{ total: 5, faces: 6, number: 1, results: [{ result: 5, active: true }] }], options: { target: 10 } };

test("a damage roll with a target number shows the target note instead of throwing", () => {
  const body = buildBody(roll, { v: 2, k: "damage", i: [["dice.base", "1d6"], ["mod.damage", 2]], c: {} }, msg);
  assert.ok(lines(body).some(l => l.includes("panel.target")), lines(body).join(" | "));
});

// Loading rules.json: one retry after a failed fetch, then a failure the GM can see; a failed reload keeps the old rules.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { setup } from "./helpers/env.mjs";

const env = setup({ modules: { "roll-lessons": { id: "roll-lessons", active: true, version: "1.6.0" } } });
const { RuleBook } = await import("../scripts/rules.mjs");
const RULES = () => JSON.parse(fs.readFileSync(new URL("../data/rules.json", import.meta.url), "utf8"));

/** fetch answers in this order: "ok" gives rules.json, "404" fails. Records each url. */
function plan(...answers) {
  const urls = [];
  globalThis.fetch = async url => {
    urls.push(url);
    return answers.shift() === "404" ? { ok: false, status: 404, json: async () => ({}) } : { ok: true, status: 200, json: async () => RULES() };
  };
  return urls;
}

/** Runs RuleBook.load() with fake timers, stepping past the 1.5 s retry wait without a real wait. */
async function load(t) {
  t.clock ??= env.fakeTimers(t);
  const clock = t.clock;
  const done = RuleBook.load();
  for (let i = 0; i < 5; i++) await clock.advance(1500);
  return done;
}

test("rules load from a cache-busting url and announce it", async t => {
  const urls = plan("ok");
  const heard = [];
  Hooks.on("roll-lessons.rulesLoaded", s => heard.push(s.state));
  assert.equal(await load(t), true);
  assert.ok(urls.at(-1).endsWith("rules.json?v=1.6.0"), urls.at(-1));
  assert.equal(RuleBook.status.state, "ok");
  assert.ok(RuleBook.status.count > 50 && "cantripUpgrade" in RuleBook.data);
  assert.deepEqual(heard, ["ok"]);
});

test("one failed fetch is retried", async t => {
  const urls = plan("404", "ok");
  assert.equal(await load(t), true);
  assert.equal(urls.length, 2);
  assert.equal(RuleBook.status.state, "ok");
});

test("two failed fetches fail with the reason and keep the rules already loaded", async t => {
  plan("ok");
  await load(t);
  const keep = RuleBook.data;
  plan("404", "404");
  assert.equal(await load(t), false);
  assert.equal(RuleBook.status.state, "failed");
  assert.equal(RuleBook.status.error, "HTTP 404");
  assert.equal(RuleBook.data, keep);
  assert.ok(env.logged.some(l => l.level === "error" && /could not load rules\.json/.test(l.msg)));
});

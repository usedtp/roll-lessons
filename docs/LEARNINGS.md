# Learnings for agents working on roll-lessons

One line each: what happens, what to do, date, how checked. Shared usedtp facts (CI, test kit, logger API, v14 sockets and queries) are in usedtp-logger docs/LEARNINGS.md; read that first.

## CI and tests
- CI is the shared usedtp workflow, pinned by SHA in .github/workflows/check.yml (the `uses` SHA and `ci-ref`). Required status check name: "check / check". Tests import the shared kit from the devDependency `usedtp-logger` (same SHA); run `npm install` once, then `npm run check` runs what CI runs. (2026-12-11)
- tests/helpers/env.mjs is kit v2 (`installWorld`, pinned at usedtp-logger bd31fd3) plus rules.json over fetch, an empty `document`, dnd5e activities by uuid (`env.uuids`), and the KIT-GAP lines: `getRoute`, `Roll.replaceFormulaData`/`safeEval`, kit Roll cannot evaluate max/min/floor/ceil, `ChatMessage.getSpeakerActor`, no `env.effect` builder. Set it up once per test file, before importing scripts. (2026-12-11)
- tests/roll-lessons.test.mjs holds the older checks (one node:test test each) on the repo helper; it has no globals of its own. New tests go in their own files. (2026-12-11)
- Kit v2's Roll cannot evaluate `(max(1,3))`; Foundry's can. Without the helper's KIT-GAP line, `resolve()` returns the formula text instead of 3. (2026-12-11, roll-lessons.test.mjs failed until fixed)
- Kit v2 puts the logger on `globalThis.UsedtpLogger` and records `selfTest.register` calls in `env.selfTests`; report outcomes are set with `env.setReportOutcome` (logged, sent, queued, rejected only; replace `log().report` for any other answer). Its `ui.notifications.warn` records type `warning`. (2026-12-11, report.test.mjs failed until changed)
- `onRulesLoaded` (render.mjs) reads `document`, so loading rules in Node needs a `document` stub. (2026-12-11, load.test.mjs)
- render.mjs called `canSeeChallenge` without importing it, so the panel threw for a non-attack roll with a target number and no save note. The golden test never reached that branch. usedtp-logger's no-undef lint (bd31fd3) found it; tests/render.test.mjs covers it. (2026-12-11, render.test.mjs failed until fixed)
- RuleBook.load() waits 1.5 s before its one retry. Loading tests live in tests/rules-load.test.mjs and step past the wait with `env.fakeTimers(t)`; `npm test` went from 3.4 s to 0.5 s. Enable fake timers once per test (a second enable throws "MockTimers is already enabled"). (2026-12-11, rules-load.test.mjs failed until fixed)
- Coverage floor is on: coverage-baseline.json, checked by `npm run check` and CI. After adding tests, raise it with `node node_modules/usedtp-logger/ci/coverage.mjs --write`; never lower a figure to get green. (2026-12-11)
- Kit v2 has no foundry.applications.api.DialogV2: the helper stubs prompt() (KIT-GAP); a test sets env.dialogAnswer to read the dialog and call its ok callback. tests/helpers/dom.mjs El now keeps listeners and has click(). report.test.mjs covers the Error/Unclear dialog. (2026-12-11, report.mjs 37% to 100%)
- rollhooks.test.mjs drives the real hooks with Hooks.callAll. A rebuilt config keeps its sources only because rollhooks restores them; without the restore the stamp reads notFromRules (checked with a probe). Skill keys come out as prof.proficient, not prof (failed until fixed). (2026-12-11)
- panel-golden.test.mjs prints only the case heading and the first 5 differing lines on a mismatch (firstDiff), not the whole file. Checked by editing the fixture: 13 lines of output. (2026-12-11)
- The shared CI checks only scripts/ and tests/; qa/ is not syntax-checked or linted. (2026-12-11, read check.yml at 69d9ec2)

## GM-side trust (1.11.1)
- Roll Lessons has no socket and no player-to-GM request: the GM's client reads roll data from every createChatMessage (markUsed, watchOff). That data is written by the roller's client, so treat every uuid and name in it as untrusted. scripts/trust.mjs `trustedEffect(message, uuid)` accepts an effect only on the message's speaker (or an item it carries) when the message's author owns the speaker. Labels use `effect.name`, never message text. (2026-12-11, tests/trust.test.mjs)
- `markUsed` re-checks "next roll" from the effect's own text and its source item's (`appliesOnce`), not the message's `x1`. (2026-12-11)
- Unverified, check live: `ChatMessage#speakerActor` and `message.author` (a User) are read for the check; the kit has no ChatMessage, so tests set them on the message. Bug found: the old to-do's "who" used `effect.parent.name`, which is the item's name for an effect on an item; now the actor's name. (2026-12-11, read offeffects.mjs at 70a40b7)

## Visibility (1.12.0)
- dnd5e 6.0.6 world settings, read in its source: `attackRollVisibility` default "none" (all | hideAC | none; data/chat-message/attack-message-data.mjs: showAC = GM or "all", showResult = GM or not "none"). `challengeVisibility` default "player" (all | player | none; `ChatMessage5e#shouldDisplayChallenge`: GM or author sees it; "player" shows it when the author is not a GM). scripts/visibility.mjs follows these and adds: a player sees everything on a creature they can observe. (2026-12-11, raw.githubusercontent.com foundryvtt/dnd5e release-6.0.6)
- Panel bodies build in Node with tests/helpers/dom.mjs (fake createElement, class selectors only) and the exported `buildBody`. A test that stubs `game.i18n.format` to print the data catches leaked numbers. (2026-12-11, tests/visibility.test.mjs; removing the checks fails 4 tests)
- Bug found (RL-2): the fallback "Target" note at the end of buildBody also showed the DC; it now follows Challenge Visibility. (2026-12-11, render.mjs)

## Rule text (1.12.1)
- 2024 rule text to check against is in the dnd5e repo: packs/_source/spells24, classes24 (YAML), at the release tag, e.g. raw.githubusercontent.com/foundryvtt/dnd5e/release-6.0.6/packs/_source/spells24/1st-level/magic-missile.yml. Rage Damage scale (identifier rage-damage): 2 at level 1, 3 at 9, 4 at 16. True Strike and Magic Missile durations: instantaneous. (2026-12-11, read)
- dnd5e counts any `roll.isCritical` as a hit whatever the AC (attack-message-data.mjs `evaluatedTargets`). Whether the 2024 PHB says the same for a 19 from an expanded range was not checked; the panel states dnd5e's behaviour. (2026-12-11)
- `RuleBook.fill` drops a sentence whose placeholder is empty or null, so pass a phrase, never null, for text that must show. (2026-12-11, read rules.mjs)
- Bugs found: Magic Missile note stated a roll-once condition not in the spell (data/rules.json); True Strike fixB used the 2014 duration (lang/en.json); Rage fallback +1 (breakdown.mjs); crit label always "natural 20" (render.mjs). (2026-12-11)

## Panels, roll log, QA (1.13.0)
- qa/ is a developer folder: not in module.zip (release.yml zip line), not checked by shared CI. qa/roll-lessons-review.js imports scripts/review.mjs from the installed module, so review.mjs must stay in scripts/. (2026-12-11)
- Bench rolls carry flag `roll-lessons.qa`; log.mjs copies it to the entry as `qa: true`; review() skips such entries. The bench collects only messages by the running user that are QA-flagged or spoken by a QA-folder actor. Unverified: that dnd5e merges `message.data.flags` from `rollAttack(..., { data })` into the created message; the QA-folder check covers it if not. (2026-12-11)
- log.mjs keeps a failure count: retry waits 30 s * 2^failures up to 30 min; one error per run of failures; tests stub setTimeout to read the waits instead of waiting. (2026-12-11, tests/log.test.mjs)
- A changed client setting default reaches only users who never set it; Foundry keeps a stored value. (2026-12-11)
- Bugs found: bench deleted every chat message created during its run, players' included (qa/roll-lessons-bench.js hook); USER-GUIDE said the bench's log phase sends and closes a report, the code checks batch files only; render-time unclear key held the message id, so every old message logged again per client per session (render.mjs). (2026-12-11)

## Panel split (1.13.1)
- Panel code: scripts/render.mjs (build, shell, inject) plus scripts/panel/parts.mjs (rows, notes, effect lines), save.mjs, attack.mjs, defense.mjs, mastery.mjs. scripts/util.mjs holds `signed` and `docFrom` and imports nothing. (2026-12-11)
- tests/panel-golden.test.mjs compares panel text for 14 rolls x 2 detail levels x player/GM with tests/fixtures/panel-golden.txt. Regenerate with `GOLDEN_WRITE=1 npm test` only for an intended wording change, and read the diff. A broken DC line fails it (checked). The fake DOM has no innerHTML, so the "spell says" sentences are not covered there. (2026-12-11)
- Two lookalike helpers are not the same, so they were not merged: render's description text (DOM-decoded, paragraphs as spaces) vs text.mjs `plainText` (fixed entity list, paragraphs as ". "), and `fromUuidSync` strict (panel: unloaded compendium entry is null) vs `strict: false` (effects, trust: returns index data). Merging either would change what players read or what the GM trusts. (2026-12-11, read code)
- Kit v2's logger has `unclear()` (recorded as level `warn` with a `key`). (2026-12-11)

## Self-test side effects (1.13.2)
- dnd5e 6.0.6 `activity.use(usage, dialog, message)`: message `{ create: false }` returns the card data and posts nothing. `EnchantActivity#applyEnchantment(profile, item, { chatMessage })` uses chatMessage only for the origin link and hooks, so it can be called without a cast. (2026-12-11, raw.githubusercontent.com foundryvtt/dnd5e release-6.0.6 module/documents/activity/enchant.mjs, mixin.mjs)
- A self-test that needs a Roll Lessons setting sets `cfg` in the GM's browser (`withCfg`) and puts it back; `game.settings.set` on a world setting reaches every client. tests/selftest.test.mjs fails on any settings write, any `.use(` or any roll without `D, M`. (2026-12-11)
- Bugs found: the self-test switched the world setting True Strike note off and on for everyone, and each True Strike or Pact of the Blade cast posted a public card (scripts/selftest.mjs). Not checked live yet. (2026-12-11, review RL-15)

## Logger adapter and reports (1.14.0)
- With usedtp-logger minimum 1.9.0 or more, shared CI requires scripts/diag.mjs to equal usedtp-logger templates/diag.mjs apart from MODULE_ID and TITLE. Copy it; never edit it here. (2026-12-11, node_modules/usedtp-logger/ci/check-module.mjs)
- The adapter reaches the logger through `globalThis.UsedtpLogger.forModule`, not `game.modules.get(...).api.register`. tests/helpers/env.mjs adds `UsedtpLogger.forModule` over the kit's logger, plus `unclear()` and `trace()`, which the kit lacks. (2026-12-11)
- `log().report()` returns logged, sent, queued, rejected, or not-saved (no logger); anything else (undefined, "limited") is a failed send. Only the first three may be told as kept. (2026-12-11, usedtp-logger MIGRATION.md section 3)
- Bugs found: every report outcome other than logged/sent/queued, and the old fallback's fake "queued", told the player the report was saved in the browser (scripts/report.mjs, scripts/diag.mjs); USER-GUIDE and README said usedtp Logger 1.0.0 was enough while module.json said 1.1.2. A test used a named character; tests now use "Test Hero". (2026-12-11)

## Dry run (1.15.0)
- usedtp Logger's dry run imports `<commit>/scripts/selftest.mjs` straight from the commit, next to the installed copy, and calls its `dryRunSetup()`. Two copies then share Foundry's hooks and settings. Pattern taken from light-cantrip (scripts/copy.mjs): every listener goes through `onHook`, which runs only while that copy acts; the branch calls `startDryRun()` before adding its hooks. (2026-12-11, node_modules/usedtp-logger/README.md, usedtp/light-cantrip scripts/copy.mjs)
- The branch registers only settings the installed copy lacks (`registerSettings(..., { onlyMissing: true })`, using `game.settings.settings`), because registering a key again replaces the installed copy's onChange. (2026-12-11, read code; not checked live)
- Read files that ship with the module relative to `import.meta.url`, not `modules/roll-lessons/...`, so a branch copy reads its own files. (2026-12-11, rules.mjs)
- The hook self-test counts listeners from `ownListeners` (copy.mjs), not by function name, so it passes with two copies loaded. (2026-12-11)
- Node test of two copies: import copy.mjs with two different query strings to get two module instances (copy.mjs imports nothing). (2026-12-11, tests/dryrun.test.mjs)
- Bugs found: none in behaviour. The first dry run is only safe in a world already on 1.15.0; older copies do not stand aside. (2026-12-11)

## Lows (1.15.1)
- review() returns `{ counts: { rolls, flagged }, flagCauses, flags }`. Entries with a `type` (pre-1.6.0 reports and panel issues) or `qa` are skipped. Reports live in usedtp Logger only. (2026-12-11, scripts/review.mjs)
- tests/roll-lessons.test.mjs: `ok`/`eq` read the value at once and register one node:test test per check, because later checks change shared state; reading inside the test callback would see the final state. (2026-12-11)
- Not changed: CHANGELOG has no 1.2.1 entry and no dates; they were not invented from memory. (2026-12-11)
- Bugs found: none in behaviour. qa/roll-lessons-review.js filtered by date after reading every log; it now passes `since` to readAllLogs. (2026-12-11)

## Heroic Inspiration reminder (1.16.0)
- dnd5e 6.0.6 keeps Heroic Inspiration at `system.attributes.inspiration` (Boolean, character actors only) and rolls a death save with `target: 10`; D20Roll#isSuccess is `total >= options.target`. (2026-12-12, raw.githubusercontent.com foundryvtt/dnd5e release-6.0.6 module/data/actor/character.mjs, documents/actor/actor.mjs, dice/basic-roll.mjs)
- The reminder line sits outside the closed breakdown, so it is added by injectPanels after the panels and before the "GM only" check would stop it; it has its own setting. "Immediately after rolling" is a 2-minute window on `message.timestamp`; inferred, not checked live: the timestamp is the creating client's clock, so a GM whose clock is far off may miss the line on a player's card. (2026-12-12)
- tests/helpers/dom.mjs did not understand `:not(.x)`, so injectPanels' "panel already there" guard never matched in Node and a second render added a second panel. The fake DOM now handles `.a:not(.b)` and `after()`. (2026-12-12, heroic.test.mjs failed until fixed)
- Test helper: `env.as(id)` switches game.user (KIT-GAP), `env.useLang()` puts the real lang/en.json strings behind game.i18n, and `env.message` passes extra fields (timestamp, system). New tests use these instead of setting game.i18n in the test file. (2026-12-12)
- The coverage floor counts selftest.mjs too, and self-test steps never run in Node: adding 30 live-only lines to it dropped it from 6% to 5% and failed the check. Live-only parts now go in their own scripts/selftest-<part>.mjs (as flight-plan does), imported by selftest.mjs; tests/selftest.test.mjs reads every selftest*.mjs for its no-settings-write and create:false rules. (2026-12-12, npm run check failed until split)

## Typed and inline rolls (1.17.0)
- dnd5e 6.0.6 sets `CONFIG.Dice.rolls = [BasicRoll, D20Roll, DamageRoll]` (dnd5e.mjs line 153), and Roll.create uses rolls[0], so in a dnd5e world a typed `/roll` is a dnd5e BasicRoll, not a Roll; a macro's `new Roll()` is a Roll. typed.mjs counts both as plain when unstamped. The kit had only `rolls: [Roll]`; the helper adds BasicRoll, D20Roll and DamageRoll (KIT-GAP). Not checked live that /roll goes through Roll.create: the self-test's "typed" part checks Roll.create. (2026-12-12, raw.githubusercontent.com foundryvtt/dnd5e release-6.0.6 dnd5e.mjs)
- An inline roll result is `a.inline-roll.inline-result` (foundry-vtt-types text-editor and Roll#toAnchor) with the roll as JSON in `data-roll`. The encoding is read as encodeURIComponent, then escape(), then raw; which one Foundry 14 uses is checked live by the self-test (an anchor from `roll.toAnchor()`). Hidden inline rolls show "???" and are skipped. (2026-12-12)
- Bug found: the "Open breakdowns by default" hint said "On by default" after RL-3 made it off (lang/en.json). Fixed in 1.17.0. (2026-12-12, read code)
- Bug found, inferred: selftest.mjs `panels()` set `open` and dispatched "toggle", then read the rows at once, but the body is built only after `await RuleBook.ready`, so with "Open breakdowns by default" off the rows could be read empty. It now awaits `panel._rlFill()`. Not checked live which clients were affected. (2026-12-12, read code)
- Bug found (self-test, scripts/selftest-heroic.mjs): a `new ChatMessage.implementation({...})` that is never created has `timestamp` null (Foundry schema: NumberField, nullable, initial null; set on create), so the 2-minute freshness check refused it and the live run showed "reminder shown (none)". Self-test cards that test time-based behaviour pass `timestamp: Date.now()`. The module is right to refuse a card with no time. (2026-12-12, Mick's live run on 1.17.0; foundry-vtt-types client/documents/chat-message.d.mts)
- Bug found (self-test, scripts/selftest-typed.mjs): `element.textContent` joins child elements with no space, so a panel row reads "+3Number in the formula" and a regex with a space fails. Read panel text element by element (`words()` in selftest-typed.mjs) or check rows one at a time. Node tests already did this through `lines()` in tests/helpers/dom.mjs, which is why they passed. (2026-12-12, Mick's live run on 1.17.0; reproduced in Node with the fake DOM)


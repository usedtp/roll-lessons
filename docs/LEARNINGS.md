# Learnings for agents working on roll-lessons

One line each: what happens, what to do, date, how checked. Shared usedtp facts (CI, test kit, logger API, v14 sockets and queries) are in usedtp-logger docs/LEARNINGS.md; read that first.

## CI and tests
- CI is the shared usedtp workflow, pinned by SHA in .github/workflows/check.yml (the `uses` SHA and `ci-ref`). Required status check name: "check / check". Tests import the shared mock from the devDependency `usedtp-logger` (same SHA); run `npm install` once before `npm test`. (2026-12-11)
- tests/helpers/env.mjs adds what this module needs to the shared kit: actors with items and effects, `fromUuidSync`, chat messages, rules.json over fetch, an empty `document`. Set it up once per test file, before importing scripts. (2026-12-11)
- tests/roll-lessons.test.mjs is the old hand-rolled suite (its own globals, 117 checks) run as one node:test test; a failure lists every failed check. New tests go in their own files on tests/helpers/env.mjs. (2026-12-11)
- The kit's logger stub is `game.modules.get("usedtp-logger").api`; main.mjs reads that before `globalThis.UsedtpLogger`, so a test stubs `selfTest` there. (2026-12-11, load.test.mjs failed until changed)
- `onRulesLoaded` (render.mjs) reads `document`, so loading rules in Node needs a `document` stub. (2026-12-11, load.test.mjs)
- The shared CI checks only scripts/ and tests/; qa/ is not syntax-checked or linted. (2026-12-11, read check.yml at 69d9ec2)

# Roll Lessons: guide for agents

Foundry VTT v14 module for dnd5e 6.x. It explains each roll in a panel on the chat card: where every number came from and which 2024 PHB rule applies. Entry point: scripts/main.mjs. Read the test lines of docs/LEARNINGS.md before changing tests: `grep -n -i -A1 "test\|mock\|kit" docs/LEARNINGS.md`.

## Tests
- Testing guide for all usedtp modules: /mnt/project-files/foundry-testing/TESTING-GUIDE.md (in the Claude project's shared folder). Read it before writing a test. Where it says "until kit v2", this repo is already on kit v2.
- `npm install` once. `npm test` prints only failures and one total. `npm run check` runs exactly what CI runs (syntax, lint with no-undef, tests, module.json and CHANGELOG, coverage floor). Run it once before each commit.
- One file while working: `node --test --test-reporter=spec tests/<name>.test.mjs`.
- Every test file starts with `setup()` from tests/helpers/env.mjs (the shared kit v2, `installWorld`, plus this module's needs). Never mock `game`, `ui`, `Hooks`, `foundry` or `CONFIG` in a test file. Anything the kit lacks goes in the helper with a `KIT-GAP:` comment.
- Panel text: tests/panel-golden.test.mjs. Regenerate tests/fixtures/panel-golden.txt with `GOLDEN_WRITE=1 npm test` only for an intended wording change, and read the diff.
- Live checks (real dnd5e rolls, the chat card, hooks in a real world) go in scripts/selftest.mjs, which usedtp Logger runs in the GM's browser.
- Live self-test steps: write new ones with `t.check` (the list form: place, do, expect, never; usedtp-logger README, "Live steps: the list form"), copied from the closest passing step (`node node_modules/usedtp-logger/ci/live-steps.mjs --like "<words>"`). CI step livesteps refuses fixed waits (setTimeout, pause, sleep) in live step files and any rise above live-steps-baseline.json. A new kind of live fault is fixed in the kit, not with a note here.

## Rules for changes
- CI also breaks your changed lines in scripts/ on purpose (9 in 10 must make a test fail, inside the check's usual time), and a CHANGELOG fix line needs a test that fails on the code before the fix and must end with `(why: <cause>)`, one of the causes in usedtp-logger ci/breakcheck.mjs `WHY`. Test fault counts in test-quality-baseline.json only go down (`node node_modules/usedtp-logger/ci/test-quality.mjs --write` after lowering one). The issue "Breaks no test caught (nightly)" lists breaks you must catch when you change those files.
- New code that reads a token's position, picks the active GM, checks what a player can see, saves a file, whispers the GMs or looks up 2024 content uses `UsedtpLogger.doors` (usedtp-logger README, "Doors"). CI counts the raw uses left in scripts/ (test-quality-baseline.json, raw* kinds); they only go down.
- Branch and PR; merge only after "check / check" passes. Any change to scripts/, lang/, data/ or styles/ gets a version bump in module.json and a CHANGELOG entry (one release per PR). Test-only changes need neither. Never delete or re-tag a release.
- Logging: `import { log } from "./diag.mjs"` and call `log()` at use time. scripts/diag.mjs must match usedtp-logger templates/diag.mjs except MODULE_ID and TITLE.
- No player character names anywhere (code, tests, docs, commits). No em-dashes.
- Add a line to docs/LEARNINGS.md for every bug or test surprise: what happens, what to do, date, how checked.

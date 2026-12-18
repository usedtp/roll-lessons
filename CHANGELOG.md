# Changelog

## 1.18.1
- Fix: the GM's "options missed this combat" summary was posted when another usedtp module's self-test removed its test combat (for example "Test Fighter: Bonus Action unused on 1 of 245 turns" after the Flight Plan self-test). A combat on the self-test's own test scene now ends with no summary. Real combats are unchanged. Turns of a test combat are still recorded while it runs, so the Roll Lessons self-test still checks coaching.

Versions follow [Semantic Versioning](https://semver.org): MAJOR for breaking changes, MINOR for new features, PATCH for fixes.


## 1.18.0

- New: coaching tips for players. In combat, on a player's own turn, right after they use their Action, one short tip says they still have their Bonus Action and names up to 3 things they can use it for (features with uses left, prepared spells with a slot). With no Bonus Action left, the tip reminds them they have Heroic Inspiration. At most one tip per turn, only that player sees it. Setting "Coaching tips on your turn", per user, on by default. Follows the 2024 rules: one Bonus Action per turn, none while Incapacitated.
- New: missed options summary for the GM. When a combat ends, the GM gets a whisper listing each combatant's turns where a Bonus Action it had went unused, and any character who held Heroic Inspiration all combat. Nothing is posted when nothing was missed. World setting "Missed options summary for the GM", on by default.
- Requires usedtp Logger 1.16.0 or newer (the self-test looks up 2024 items only).
- Self-test: new part "coach".

## 1.17.2

- Fixed: a cantrip's damage at level 5 and up, and a spell cast with a higher-level slot, were labelled "the dice listed on the spell" though dnd5e had already added dice (a level 11 Fire Bolt rolls 3d10, the spell lists 1d10). The row now says Cantrip Upgrade with the spell's own dice and the character level, or names the slot the spell was cast with and the spell's own level and dice.
- Fixed: dice written with a class level in the formula (for example `@classes.monk.levels`) were explained with the cantrip rule (levels 5, 11 and 17). They now get their own line.
- Checked for levels 1 to 20: Proficiency Bonus, Jack of All Trades, Rage Damage, True Strike's extra dice, Weapon Mastery wording. All read the character's real level from dnd5e already. New tests at levels 1, 5, 11 and 20.
- Self-test: new part "levels".

## 1.17.1

- Fixed (self-test only, no change at the table): the "heroic" part built its test card without a time, and the reminder only shows on cards from the last two minutes, so it reported "reminder shown (none)". The card now gets the time a real card gets on create.
- Fixed (self-test only): the "typed" part read the panel's text with no space between a row's number and its label ("+3Number in the formula"), so the typed number row check failed. It now reads each part separately.

## 1.17.0

- New: breakdowns for rolls typed in chat (`/roll 1d20+5`), made by a macro, or written inline (`[[1d20+5]]`). The panel shows each die and what it rolled (kept and dropped dice, dice modifiers in plain words, `2d20kh` and `2d20kl` named as Advantage and Disadvantage), each typed number and the total. It says such a roll cannot show which rule a number comes from. Inline rolls get one panel each after the message text. Roll table draws get none. World setting "Breakdowns for typed and inline rolls", on by default.
- Fixed: the setting hint said "Open breakdowns by default" was on by default; it has been off since 1.13.0.
- Fixed: the self-test read a closed panel's rows before they were built, so with "Open breakdowns by default" off its panel checks could fail. It now waits for each panel to build.
- Self-test: new part "typed".

## 1.16.0

- New: Heroic Inspiration reminder (2024 PHB). Right after a failed attack roll, saving throw or ability check by a character who has Heroic Inspiration, a line under the roll says they can spend it to reroll the d20 and what to add to the new die. Only the character's owners and the GM see it, only on fresh cards, and only when they can see the roll failed. World setting "Heroic Inspiration reminder", on by default.
- Self-test: new part "heroic" (a failed save, a passed save, and no reminder without Heroic Inspiration).

## 1.15.2

- Fixed: a roll with a target number that no save or attack note explains (for example a damage roll with a DC) made the panel fail with "canSeeChallenge is not defined". render.mjs now imports it. Found by the new no-undef lint.

## 1.15.1

- Internal: the roll log review reads roll entries only. The old report and panel-issue grouping, kept for logs written before 1.6.0, is gone; such entries are still skipped. `readAllLogs` loses its `onlyReports` option. The developer script qa/roll-lessons-review.js needs Roll Lessons 1.15.1 or newer (review RL-14).
- Internal: every logic check in the tests is now its own test, so a failure names the check (review RL-14).

## 1.15.0

- A branch can be tested in a live world before release with usedtp Logger's dry run (`UsedtpLogger.selfTest.dryRun`). While it runs, only the branch copy adds panels and writes the roll log; the installed copy steps aside and takes over again afterwards. Needs Roll Lessons 1.15.0 or newer installed (review RL-5).
- The self-test is split into parts that can run alone: rules, checks, saves, attacks, spells, true-strike, hooks (review RL-5).
- Rule text is read from the copy's own folder, so a dry run uses the branch's rules.json.
- Internal: hooks moved from main.mjs to wire.mjs and rollhooks.mjs; no change to what players see.

## 1.14.0

- Requires usedtp Logger 1.9.0 or newer. scripts/diag.mjs is now the shared usedtp Logger adapter, unchanged apart from the module name (review RL-13).
- A report that was not kept is no longer described as saved. Before, a report refused by the GM's browser, sent with usedtp Logger turned off, or lost in sending showed "Your report is saved in this browser and will be sent when a GM connects." Each case now has its own warning (review RL-13).

## 1.13.2

- The self-test that usedtp Logger runs in the GM's browser after an update no longer changes world settings (True Strike note) or posts True Strike and Pact of the Blade cast cards to chat for everyone. It changes settings in the GM's browser for one step only and applies the enchantments without casting (review RL-15).

## 1.13.1

- No change to what players or the GM see. The chat panel code is split out of scripts/render.mjs (660 lines) into scripts/panel/ (parts, save, attack, defense, mastery), and repeated helpers (sign formatting, UUID lookup, the save DC line) now live in one place each (review RL-6).
- New test renders a fixed set of rolls with the real text file and fails on any change to panel wording.

## 1.13.0

- Faster chat: "Open breakdowns by default" is now off, so a panel is built only when it is opened. Users who set it themselves keep their choice (review RL-3).
- A rule gap in a panel is logged once per rule and reason, not once per message on every chat render (review RL-3).
- Roll log: a failed write is retried with longer waits (30 s, doubling, up to 30 minutes) and logs one error, not one every 30 seconds. At most 5,000 entries wait in memory. What is waiting is written when the page closes. Reading the log runs 8 files at a time, and `api.review({ since: "YYYY-MM-DD" })` skips older days without listing them (review RL-12).
- The module zip no longer ships the qa/ folder; the test bench and log review script stay in the GitHub repository as developer tools (review RL-8).
- Test bench: deletes only its own messages (a player's message posted during a run is kept), marks its rolls QA in the roll log, and the review skips them. USER-GUIDE now says what its "log" phase does (review RL-8).

## 1.12.1

Rule text checked against the 2024 SRD content in dnd5e 6.0.6.

- Magic Missile note: removed the claim that the "roll damage once" rule only covers saving throws. It now says what the spell says (3 darts, +1 per slot level above 1, 1d4 + 1 Force each, all strike at the same time) and leaves one roll or one per dart to the GM (review RL-4).
- True Strike "How to fix" no longer says the spell lasts until your next turn. The 2024 spell is instantaneous: its attack is made as part of casting it (review RL-9).
- Rage Damage note: when the bonus cannot be read, the value now comes from the Barbarian's Rage Damage scale or level (+2, +3 at 9, +4 at 16). If neither is known, it says "your Rage Damage" with that table, instead of a wrong "+1" (review RL-10).
- A Critical Hit on a 19 (or lower, from an expanded critical range) now names the die it rolled instead of "natural 20" (review RL-11).

## 1.12.0

- Players now see only what dnd5e's Visibility settings allow (review RL-2). Attack Result Visibility decides whether a player sees Hit or Miss and the target's AC; new short lines "Hit." and "Miss." when the AC is hidden. Challenge Visibility decides whether a player sees a DC and Succeeded or Failed. A True Strike "would have hit" line needs the AC to be visible.
- Resistances, immunities and vulnerabilities (with the effects that grant them), and how a caster's DC is built, show to a player only for creatures they can observe. Otherwise the DC shows as "DC 15, set on (spell)".
- The GM, and players on their own creatures, see everything as before.
- USER-GUIDE: "GM only" hides the panel, not the data stored in the roll.

## 1.11.1

- Fixed (security): the GM's browser no longer trusts the effect list a roll message carries. Before marking a one-roll effect as used, or offering a "Turn on" button in Table Check, it checks that the effect sits on the message's speaker (or an item the speaker carries), that the message's author owns that speaker, and, for "used", that the effect's own text says it applies to the next roll. The button and its text use the effect's real name. A player could before make the GM's browser flag any effect in the world, or show a "Turn on" button for an effect other than the one named (review RL-1).

## 1.11.0

- True Strike reminder: no reminder for a weapon the cantrip cannot use (not proficient, or worth less than 1 CP). A simple or martial weapon with no price set still counts.
- New: a weapon that carries True Strike but fails one of those checks says the cantrip cannot use it.
- Thirsting Blade and Devouring Blade now bring the Extra Attack line, on the pact weapon only.
- On a pact weapon, the reminder names an ability change only when True Strike beats the pact weapon's own Spellcasting Attack.
- The live self-test has six more steps for these.

## 1.10.1

- Removed the naming of bonuses added by Automated Conditions 5e, and the `ac5eApplied` field in new roll log entries.
- Kept: the repair for damage formulas that another module splits inside brackets.

## 1.10.0

- New: True Strike reminder on weapon attacks. A creature that knows True Strike and attacks without casting it is told what the cantrip would have added, when it would help. A weapon that carries True Strike but rolls its normal Attack is flagged. A missed attack says when True Strike would have hit.
- New setting "True Strike reminder" (world, on by default).
- The live self-test checks the reminder with a level 5 test caster and a Light Crossbow.
- Verified on Foundry 14.371.

## 1.9.0

- The live self-test now also checks: tool check, an effect that gives Advantage is named, a save with a target number, concentration, initiative, the natural 1 note on attacks, Magic Missile's one-dart note, healing labels, Advanced detail hides rule text, one Roll Lessons listener per roll hook, and no page-wide `:has()` style rule. It uses a test caster as well as the test goblin.
- Fixed: with dnd5e's "Dexterity tiebreaker" setting on, the initiative panel named the small decimal (for example +0.14) as "Not from a Player's Handbook rule". It is now labelled "Initiative tiebreaker". Found by the new self-test.
- Removed `qa/roll-lessons-qa.js`. It needed one world's characters; its checks are now in the self-test.

## 1.8.0

- The GM to-do bar and the effect check on spell and feature cards moved to Table Check 0.2.0. Their two settings are gone from Roll Lessons.
- With Table Check active, "effect turned off" items (Rage turned off) go to Table Check's to-do bar. Without it they are not shown.
- Roll Lessons no longer uses its own socket.
- Table Check is listed as a recommended module.

## 1.7.0 - 2026-11-28

- Live self-test, run by usedtp Logger once after each update in the GM's browser: rule text loads; a test goblin's Strength check, proficient and unproficient skills, forced Disadvantage, Longsword attack and damage each get a panel whose rows add up and are all explained; a hidden roll gets no panel. Nothing is posted to chat.
- Requires usedtp Logger 1.1.2 or newer.
- MIT LICENSE added and shipped in the release.

## 1.6.0 - 2026-11-06

Diagnostics and reports now go through usedtp Logger.

- Requires usedtp Logger 1.0.0 or newer. Foundry installs it with Roll Lessons.
- Error and Unclear reports keep their dialog (tick the lines, add a comment) and are sent through usedtp Logger, which delivers them to the GM and queues them while no GM is online. The GM reads them in usedtp Logger's Log viewer, under Roll Lessons.
- Panel rows that can't be explained, and errors inside Roll Lessons, are logged to usedtp Logger instead of the roll log and the browser console.
- Removed: the Roll Lessons reports window and its settings button, report status marking, the Debug logging setting, and report delivery by Roll Lessons' own socket. The socket is kept only to apply effects for players.
- The roll log (`Data/roll-lessons-logs/`) is unchanged and records rolls only. Reports already in it stay readable by `qa/roll-lessons-review.js`.
- Releases publish automatically when module.json gets a new version on main.

## 1.5.1 - 2026-10-18

Fixes from Error and Unclear reports.

### Fixed
- Saving throws: the panel now says which ability the spell calls for and why that modifier is added, what a saving throw and a DC are, and what the result means for the creature (resists the effect, takes half damage, or the effect happens).
- "No proficiency" on a save names only the save rolled ("not proficient in Dexterity saving throws") instead of listing the saves the creature is proficient in.
- The die row reads "d20 roll" instead of "Die (d20)".
- Attacks and damage say why they use their ability: melee Strength, ranged Dexterity, Finesse, spellcasting, or an effect. True Strike is named on the modifier row with its rule: the attack uses the spellcasting ability instead of Strength or Dexterity.
- An attack rolled with no ability modifier gets a "No ability modifier" row naming the expected one, with a warning.

### New
- "Not applied" note: an effect that would change the roll but is turned off, expired or suppressed is named, with the bonus or Advantage it would give (for example Rage turned off, so its Rage Damage is missing).
- Weapon Mastery note on attacks: the property's 2024 Player's Handbook rule, and a warning when no Weapon Mastery feature or Weapon Master feat grants it.
- Effect check on spell and feature cards: when an effect from Rage, Mage Armor, Bless, Shield or similar never reached the creature it is for (dnd5e applies effects only when Apply is clicked, only to selected tokens, and skips creatures the player doesn't own), the card says which creatures are missing it and what it changes, and applies it with one click. Creatures the player doesn't own are applied by the GM's browser. Also covers effects that are turned off and hand-made copies that change nothing. World setting "Effect check on spell and feature cards", on by default.
- GM to-do bar: an orange bar at the top of the GM's screen, with a notice, whenever the GM needs to apply something: an effect from a spell or feature card that never reached its creature (checked 20 seconds after the card, so players can apply it first), damage or healing rolled against a target whose hit points did not change after 45 seconds, and an effect turned off that a roll just needed (such as Rage). Each item has the button that fixes it: Apply, Apply full or half damage, Apply healing, Turn on. World setting "GM to-do bar", on by default.
- An attack rolled with no target says so, with how to target before rolling.
- Breakdowns open by default.
- Every warning ends with a "How to fix" line: the steps on the sheet or in the roll window that correct it, such as turning Rage back on, deleting an effect applied too early, or picking the missing ability.

## 1.5.0 - 2026-10-13

### Fixed
- A skill bonus written as a formula (Thaumaturge: Wisdom modifier, minimum +1) showed +1 instead of its real value. Formulas inside formulas are now resolved fully.
- A false "Added after the roll was set up" row appeared when a roll held a bracketed bonus such as "(max(1,3))". The check now counts every flat part of the roll.

### New
- Every bonus or penalty from an effect names the effect and where it came from, for example "Penalty: Slivered, from (caster)'s Mind Sliver", followed by the rule sentence from the effect or the spell, the amount in words for formulas, and how long it lasts.
- Conditions behind advantage or disadvantage show their 2024 Player's Handbook rule text.
- Timing warnings: an effect that applies to one roll only ("the next saving throw") says so and asks to be removed after the roll; a second roll that still finds it is warned; an effect applied by the same casting whose save is being rolled is flagged as applied too early; an effect past its duration is flagged.
- "Error" and "Unclear" buttons under every breakdown. A report can mark lines and add a comment. It goes to the GM's roll log; with no GM online it waits in the player's browser and is sent when a GM connects. World setting "Error and Unclear buttons", on by default.
- GM window "Roll Lessons reports" (module settings) lists reports with filters, status and a link to the chat message.
- `qa/roll-lessons-review.js` reads every log file, groups reports by cause, lists rolls the module flagged itself, and marks reports fixed.
- Roll log: each write is a new file in a folder per day (`Data/roll-lessons-logs/YYYY-MM-DD/`), with no limit per day. Files from earlier versions are still read. Old logs are deleted by hand; browsers cannot delete files through Foundry.
- Test bench: new "effects" phase (spell penalty with source, formula skill bonus, Bless, Poisoned, timing warnings) and checks for batch logs and reports.

## 1.4.0 - 2026-10-12

### Fixed
- Rows no longer read "Not identified" because the rule text had not finished loading in that browser. Rule text now starts loading earlier, panels wait for it, and a panel opened too early rebuilds itself once the text arrives.
- If the rule text cannot be loaded at all, the panel says so, shows the error and the address it tried, and retries when reopened.
- The rule text request carries the module version, so a browser cannot reuse a copy cached from an older version after an update.
- True Strike's extra damage was explained as "Not from a Player's Handbook rule". Automated Conditions 5e splits damage formulas on every "+", including inside brackets; Roll Lessons now rejoins the pieces before explaining them.
- Roll log: subtracted dice (Mind Sliver's -1d4 on a save) were counted as added and flagged as unaccounted.

### New
- Damage that can only total 0 (no dice and no bonus, such as True Strike's extra Radiant damage below level 5) is hidden from the chat card and gets no breakdown. World setting "Hide damage that can only be 0", on by default. The roll stays in the data.
- "Cantrip Upgrade" row for cantrip dice that grow at levels 5, 11 and 17, showing the dice actually rolled.
- A row that still cannot be explained says why (rule text missing for a named key, or not loaded) and is recorded in the roll log with the user, browser and versions.
- Tests: `npm test`. GitHub Actions run them on every push and build the release files.

## 1.3.0

### Fixed
- Damage rolled through the roll window no longer shows "Source not found". Rage and ability modifiers that the window turns into plain numbers keep their labels.
- A hit point setting (Tough) is no longer shown as a damage source.
- Rows with no source are replaced by Player's Handbook matching: a plain number is matched to the sources the rules allow for that roll type, including two sources merged into one number.

### New
- Bonuses added by Automated Conditions 5e are named by the effect that granted them.
- Saves and checks with no proficiency show a "+0 No proficiency" row naming the proficiencies the creature does have.
- Saves against a spell or ability show how the DC is built (8 + spellcasting modifier + Proficiency Bonus), whether the save succeeded, and what the spell text says happens.
- Save results folded into spell cards by dnd5e's "Summary Chat Cards" now carry the full breakdown.
- Attacks show Hit or Miss against each target's Armor Class; natural 1 and 20 are called out.
- Damage shows each target's Resistance, Immunity or Vulnerability to the damage type, its source, and the damage taken.
- Roll log: every roll's breakdown is saved to `Data/roll-lessons-logs/` (one file per day) by the GM's browser. GM setting "Roll log", on by default.
- Test bench `qa/roll-lessons-bench.js` covering every weapon and spell in the installed compendiums.

### Install
Manifest URL: `https://github.com/usedtp/roll-lessons/releases/latest/download/module.json`

Requires Foundry VTT v14 and dnd5e 6.0.0 or newer.

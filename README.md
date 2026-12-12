# Roll Lessons

A Foundry VTT module for the dnd5e system. It adds a collapsible panel under every roll in chat that lists each number in the total, where it came from, and the rule behind it. Built to teach players how their numbers are made.

## Requirements

- Foundry VTT v14
- dnd5e system 6.0.0 or newer (built against 6.0.6)
- [usedtp Logger](https://github.com/usedtp/usedtp-logger) 1.9.0 or newer. Foundry installs it with Roll Lessons; enable both in the world.

## Install

1. In Foundry, open **Add-on Modules**, then **Install Module**.
2. Paste this into **Manifest URL** and click **Install**:
   `https://github.com/usedtp/roll-lessons/releases/latest/download/module.json`
3. Launch your world as GM. Open **Game Settings**, **Manage Modules**, tick **Roll Lessons**, click **Save Module Settings**.
4. Make a roll. A "How this total was built" header appears under it.

## Update

Open **Add-on Modules** and click **Update** next to Roll Lessons.

## What it shows

- The d20 that counted, plus any die dropped by advantage or disadvantage, and why.
- Every modifier with its value, name, and rule text: ability modifier, proficiency, Expertise, magic bonus, cover, conditions, situational bonuses.
- Damage dice and flat bonuses, with the source of every number. Numbers dnd5e passes without a label are matched to the 2024 Player's Handbook sources for that roll, including two sources merged into one number (Strength +4 and Rage +2 shown as 6).
- "No proficiency" rows that name the proficiencies the creature does have.
- Bonuses and penalties from effects, named with their source ("Penalty: Slivered, from the caster's Mind Sliver"), the rule sentence, the amount in words for formulas, and how long they last.
- Conditions behind advantage or disadvantage, with their Player's Handbook rule text.
- Timing warnings: an effect that applies to one roll only, one already used by an earlier roll, one applied before the save that decides it, and one past its duration.
- Attacks: Hit or Miss against each target's Armor Class.
- Saves against a spell or ability: how the DC is built (8 + spellcasting modifier + Proficiency Bonus), Succeeded or Failed, and what the spell says happens. Also shown on the save results folded into spell cards.
- Damage: each target's Resistance, Immunity or Vulnerability, its source, and the damage taken.
- Active traits such as Halfling Lucky, Elven Accuracy and Reliable Talent.
- Natural 1 and critical hit rules.

Covers attacks, damage, healing, ability checks, skill checks, tool checks, saving throws, initiative, concentration, death saves and hit dice. Works for player characters, NPCs and monsters. Rolls typed in chat, made by a macro, or written inline get a simpler panel: the dice, the typed numbers and the total.

## Settings

Open **Game Settings**, **Configure Settings**, **Roll Lessons**.

| Setting | Default | Effect |
|---|---|---|
| Enable Roll Lessons | On | Turns breakdowns on or off |
| Who sees the breakdown | Everyone | Everyone, or GM only |
| Detail level | Beginner | Beginner shows rule text. Advanced shows labels and values |
| Open breakdowns by default | Off | Shows each panel open under its roll |
| Custom rule text (JSON) | Empty | Overrides the wording of any rule |
| Roll log (GM) | On | Saves every roll's breakdown to `Data/roll-lessons-logs/`, one folder per day |
| Hide damage that can only be 0 | On | Hides damage rolls that can only total 0, such as True Strike's extra damage below level 5 |
| Error and Unclear buttons | On | Shows the report buttons under every breakdown |
| True Strike reminder | On | On weapon attacks, says when casting True Strike or rolling its Spellcasting Attack would have been better, and when the cantrip cannot use the weapon (not proficient, or worth less than 1 CP) |
| Heroic Inspiration reminder | On | Right after a failed attack, save or check by a character who has Heroic Inspiration, a line under the roll says they can spend it to reroll the d20, and what to add to the new die |
| Breakdowns for typed and inline rolls | On | Rolls typed in chat (`/roll`), made by a macro, or inline (`[[1d20+5]]`) get a panel with each die, each typed number and the total |
| Coaching tips on your turn (each user) | On | In combat, after a player uses their Action on their own turn, one short tip: a Bonus Action they still have, or their Heroic Inspiration. At most one per turn; only that player sees it |
| Missed options summary for the GM | On | When a combat ends, the GM gets a whisper listing each combatant's turns where a Bonus Action they had went unused, and any character who held Heroic Inspiration all combat |

The GM to-do bar and the effect check on spell and feature cards moved to [Table Check](https://github.com/usedtp/table-check) in 1.8.0. With Table Check active, Roll Lessons still adds "effect turned off" items (Rage turned off) to its to-do bar.

Full details, limits and troubleshooting: [USER-GUIDE.md](USER-GUIDE.md).

## Notes

- Rule text follows the 2024 Player's Handbook.
- Only rolls made after the module is enabled get a panel.
- Rolls typed in chat (`/roll 1d20+5`) are not dnd5e rolls and get no panel.
- Tested live with Foundry 14.369 and dnd5e 6.0.6. `qa/roll-lessons-bench.js` (developer tool in this repository, not in the module zip) rolls every weapon and spell in your compendiums and checks each breakdown.
- Changes per version: [CHANGELOG.md](CHANGELOG.md).

## Self-test

On the first load of each new version, usedtp Logger runs a self-test in the GM's browser with a test goblin and a test caster: rule text, ability check, proficient and unproficient skill, tool check, forced Disadvantage, an effect that gives Advantage, a save with a target number, concentration, initiative, weapon attack and damage, the natural 1 note, Magic Missile's one-dart note, healing labels, dice scaled by level (a level 11 Fire Bolt, Burning Hands with a level 3 slot and with its own), Advanced detail, the Heroic Inspiration reminder (a failed and a passed save, and no reminder without it), typed and inline roll panels (a typed `2d20kh + 3`, an inline `1d20 + 2`, and none on a dnd5e roll), the True Strike reminder (a level 5 test caster with a Light Crossbow, before and after casting, with the setting off, and a goblin without the spell; weapons the cantrip cannot use; a pact weapon with Thirsting Blade), a hidden roll, one listener per roll hook, and no page-wide `:has()` style rule. Rolls and spell effects are not posted to chat, and no world setting is changed. The GM gets a whispered result; failures show in usedtp Logger under Roll Lessons.

To test a branch before it is released, in a world that runs Roll Lessons 1.15.0 or newer, run this as the GM from a macro or the console: `UsedtpLogger.selfTest.dryRun({ repo: "usedtp/roll-lessons", sha: "<full commit>" })`. Add `only: ["checks"]` to run one part. The parts are rules, checks, saves, attacks, spells, true-strike and hooks.

## Report a problem

In the game: click **Error** or **Unclear** under the breakdown. Mark the lines that are wrong, add a comment if you want, and send. Reports go through usedtp Logger; the GM reads them in **Configure Settings**, **usedtp Logger**, **Open logs**.

On GitHub: open an issue with your Foundry and dnd5e versions and the day's folder from `Data/roll-lessons-logs/`.

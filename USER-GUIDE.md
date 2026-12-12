# Roll Lessons User Guide

Roll Lessons adds a collapsible panel under every dnd5e roll in chat. The panel lists each number in the total, where it came from, and the rule behind it.

Requirements: Foundry VTT v14, dnd5e system 6.0.0 or newer (built against 6.0.6), and usedtp Logger 1.16.0 or newer. Installing from the Manifest URL installs usedtp Logger too; enable both modules in the world. usedtp Logger keeps the error log and the Error and Unclear reports for every usedtp module.

## Install

1. Find your User Data folder. Foundry's main menu (the setup screen) shows it as User Data Path on the Configuration tab. Defaults:
   - Windows: `%localappdata%/FoundryVTT`
   - macOS: `~/Library/Application Support/FoundryVTT`
   - Linux: `/home/$USER/.local/share/FoundryVTT`
2. Close Foundry completely.
3. Create the folder `{User Data}/Data/modules/roll-lessons/` and unzip `module.zip` into it. The result must be `Data/modules/roll-lessons/module.json`.
4. Start Foundry. Roll Lessons now appears on the Add-on Modules tab of the setup screen.
5. Launch your world as GM. Open Game Settings, Manage Modules, tick Roll Lessons, Save Module Settings. Foundry reloads the world.
6. Make a roll. A "How this total was built" header appears under it.

If Foundry runs on a hosting service instead of your computer, upload the `roll-lessons` folder into `Data/modules/` with that service's file manager, then follow steps 4 to 6.

## Rules source

Rule text follows the 2024 Player's Handbook. Where dnd5e's automation differs from the book (for example, Magic Missile rolls one dart), the panel says so.

## Install from GitHub

In Foundry's setup screen: Add-on Modules, Install Module, paste this Manifest URL and click Install:

`https://github.com/usedtp/roll-lessons/releases/latest/download/module.json`

Foundry then offers updates whenever a new release is published.

## Settings

Open Game Settings, Configure Settings, Roll Lessons.

| Setting | Scope | Default | Effect |
|---|---|---|---|
| Enable Roll Lessons | World | On | Turns breakdowns on or off. Only rolls made after enabling carry a breakdown. |
| Who sees the breakdown | World | Everyone | Everyone, or GM only. GM only hides the panel; the breakdown is still stored in each roll's data. |
| Detail level | Each user | Beginner | Beginner shows rule text. Advanced shows labels and values only. |
| Open breakdowns by default | Each user | Off | Shows each panel open under its roll. Off builds a panel only when it is opened, which keeps long chat logs fast. |
| Custom rule text (JSON) | World | Empty | Overrides wording. Applies on save, also to old messages. |
| Roll log | World, GM only | On | Saves every roll's breakdown to `Data/roll-lessons-logs/YYYY-MM-DD/`, a new file every 30 seconds while rolls are made, written by the GM's browser. |
| Hide damage that can only be 0 | World | On | Hides damage rolls with no dice and no bonus (for example True Strike's extra Radiant damage below level 5) from chat cards and breakdowns. The roll is kept in the data. |
| Error and Unclear buttons | World | On | Shows the report buttons under every breakdown. |
| True Strike reminder | World | On | On weapon attacks: a creature that knows True Strike but did not cast it is told what it would have added, when it would help. A weapon carrying True Strike that rolls its normal Attack is flagged. True Strike needs a weapon you are proficient with that is worth at least 1 CP: no reminder for other weapons, and True Strike cast on one is flagged. A simple or martial weapon with no price set counts. Thirsting Blade and Devouring Blade add the Extra Attack line on the pact weapon only. Advanced detail shows the title, any "would have hit" line and How to fix. |
| Heroic Inspiration reminder | World | On | 2024 PHB: a player character with Heroic Inspiration can spend it to reroll any die right after rolling it, and must use the new roll. Right after a failed attack roll, saving throw or ability check (a death save below 10 too), a green line under the roll says so and gives the modifier to add to the new d20. Shown only to the character's owners and the GM, only on a card from the last 2 minutes, and only when that person can see the roll failed (dnd5e's Challenge Visibility and Attack Result Visibility). An attack counts as failed only when it misses every target. A check with no DC, an attack with no target, and initiative get no line. Shown even when breakdowns are for the GM only. Advanced detail drops the rule sentence. |
| Breakdowns for typed and inline rolls | World | On | Adds the simpler panel to rolls typed in chat, made by a macro, or written inline. Follows "Who sees the breakdown". |
| Coaching tips on your turn | Each user | On | 2024 PHB, Bonus Actions: you can take one Bonus Action on your turn when a feature, spell or item says you can. In combat, on your own turn, right after you use your Action (an Action usage card for your character), a short tip says you still have your Bonus Action and names up to 3 things you can use it for, or, if none is left, that you have Heroic Inspiration. At most one tip per turn, shown only to the player who made the card, as a notification. Counts only items with a Bonus Action activity and uses left, spells that are prepared with a slot of their level or higher (cantrips, at will and innate need none), and nothing while the character is Incapacitated. Advanced detail drops the rule sentence. |
| Missed options summary for the GM | World, GM only | On | When a combat is deleted (ended), one GM whispers the GMs a list: for each combatant, the turns where it had a Bonus Action option at the start of its turn and used none, with up to 3 of those options, and any character who had Heroic Inspiration on every one of its turns. Nothing is posted when nothing was missed. Each browser records turns in memory only, so after a reload the summary covers only turns seen since. |

What players see about other creatures follows dnd5e's own Visibility settings (Configure Settings, dnd5e, Visibility):

- Attack Result Visibility: "Hide all" shows players no hit or miss, "Show only results" shows Hit or Miss without the AC, "Show results & target ACs" shows both.
- Challenge Visibility: when it hides a DC from a player, the panel shows no DC and no Succeeded or Failed.
- A player sees resistances, immunities and vulnerabilities, and how a caster's DC is built, only on creatures they can observe.
- On their own creatures, and for the GM, everything is shown.

## Reading a panel

Click "How this total was built" under a roll. The panel content is built the first time you open it.

- d20 roll: the d20 result that counted, plus any dropped die from advantage or disadvantage.
- Advantage or Disadvantage box: lists the effects found that cause it. If none is found, the panel says dnd5e did not report a reason. It may have been picked in the roll dialog or with a held key.
- Modifier rows: one per modifier, with the signed value, its name, and the rule text. Examples: ability modifier, proficiency bonus, Expertise (proficiency counted double), half proficiency, magic weapon bonus, cover, condition penalties, situational bonus.
- Rows in italics: a value the module could not name. The number is still correct.
- "Fixed number in the damage formula": a number typed into the weapon or activity damage formula. If it matches an ability modifier, the panel says so and how to replace it with @mod.
- "Damage bonus: (effect)": a damage bonus from an effect such as Rage, named by the effect that sets it.
- "Bonus" or "Penalty" rows from effects: each effect is named with where it came from ("Slivered, from (caster)'s Mind Sliver" when one creature's spell affects another; "Thaumaturge, from Divine Order" for a creature's own feature). Under it: the rule sentence taken from the effect's description, or from the spell or feature that made it; the amount in words when it is a formula ("Wisdom modifier, minimum +1"); and the duration ("1 round", "Concentration, 9 rounds left").
- "No rule text found on this effect": the effect and the item it came from have no sentence about this kind of roll. Add a description to the effect.
- Warnings, in an orange box:
  - "applies to one roll only": the rule says "the next saving throw" (or attack roll, or check). This roll uses it up; remove the effect.
  - "an earlier roll already used": a second roll found an effect that applies to one roll only. It should have been removed.
  - "applied by the same casting": a save against a spell found a penalty that the same casting of that spell made. It should only be applied after a failed save.
  - "comes from (spell), which this save is against": same as above when the casting time is not known. If the effect came from an earlier casting, it applies.
  - "duration has run out": the effect is past its duration but still on the creature.
- Conditions in the Advantage or Disadvantage box show the condition's rule text from the 2024 Player's Handbook, for example "Poisoned: You have Disadvantage on attack rolls and ability checks."
- Every loose number is traced in this order: the character's damage bonus for the attack type, the weapon's damage bonus, the activity's own damage parts, every bonus setting on the character, then every active effect on the character and the item. The row names the first match.
- "Source not found": shown only when none of those hold the number. It lists what was checked and the exact roll part. That means another module or a manual edit added it.
- Active traits: Halfling Lucky, Elven Accuracy, Reliable Talent, minimum or maximum die results, extended critical range.
- Natural 1 box: appears when an attack rolls a natural 1, which always misses.
- Critical hit box: appears on critical attacks and damage, with the critical damage rule.
- Target number: shown when the roll has a DC or AC target.
- Ability modifier rows on attacks and damage say why that ability is used: melee weapons use Strength, ranged weapons Dexterity, Finesse weapons the higher of the two, spells the spellcasting ability, or an effect such as True Strike.
- "No ability modifier": dnd5e added none to an attack. The row names the expected modifier; check the ability chosen in the roll window.
- Save against a spell: which ability the spell calls for, what a saving throw and a DC are, how the DC is built, and what the result means for the creature (resists, half damage, or the effect happens).
- Not applied: an effect on the creature that would change this roll but is turned off, expired or suppressed, such as Rage after it ends.
- Weapon Mastery: the mastery property's rule, and a warning when no Weapon Mastery feature or Weapon Master feat grants it.
- How to fix: every warning is followed by a green line with the steps that correct it.
- Total: the final result.
- Error and Unclear buttons: see Reports below.

Damage rolls show each set of dice with what it rolled, then each flat modifier. Healing, hit dice, death saves, concentration, initiative, ability checks, skill checks, tool checks, saving throws and attacks all use the same panel.

## Changing the rule text

Paste JSON into Custom rule text. Each key matches an entry in `data/rules.json`. Only the keys you list change.

```json
{
  "prof.expertise": {
    "title": "Expertise",
    "text": "Your proficiency bonus counts twice here."
  }
}
```

Placeholders you can use in text: `{ability}`, `{cr}`, `{score}`, `{mod}`, `{prof}`, `{level}`, `{status}`, `{target}`, `{threshold}`, `{minimum}`, `{maximum}`. A sentence that uses a placeholder with no value is left out. Invalid JSON is ignored and a warning appears at load.

## Who it covers

- Player characters, NPCs and monsters, including unlinked tokens. NPC proficiency text shows challenge rating (CR) instead of level.
- Blind and whispered rolls: the panel only appears for users allowed to see the roll's content. A GM's hidden monster roll stays hidden.
- Rolls typed in chat (`/roll 1d20+5`), made by a macro, or written inline in a message (`[[1d20+5]]`) get a simpler panel: each die with what it rolled (kept and dropped dice, and what `kh`, `kl`, `r`, `x` and other dice modifiers do), each typed number, and the total. `2d20kh` and `2d20kl` are named as Advantage and Disadvantage. Such rolls carry no record of where a number came from, so the panel cannot name the rule, and in Beginner detail says a roll from the character sheet would. A formula that multiplies or divides says its rows do not add up. An inline roll's panel comes after the message text, named by its formula and total. Roll table draws and hidden inline rolls (`???`) get none. No Error and Unclear buttons on these panels.

## Limits

- Rolls made before the module was enabled have no panel.
- A modifier added by another module or macro that does not go through dnd5e's roll configuration appears as "Unnamed effect" with its value.
- Advantage and disadvantage reasons come from active effects on the roll mode fields, dnd5e applied rules, and the skill plus tool double proficiency case. Sources set any other way (dialog choice, held key, travel pace) show "dnd5e did not report a reason".
- Initiative panels from the combat tracker depend on dnd5e passing its configuration through. If one is missing, roll initiative from the character sheet.
- Effect durations are tracked by Foundry, not by Roll Lessons. The panel reads what the effect says. In combat, Foundry turns an effect off when its rounds run out; outside combat, rounds do not pass, so remove short effects by hand.
- An effect applied by hand with no origin is named, but its source is not. Effects applied from a spell or feature card carry their origin.
- Browsers cannot delete files through Foundry, so old logs are deleted by hand from `Data/roll-lessons-logs/`.
- Checked against the dnd5e 6.0.6 source and with the QA bench in a live Foundry 14.369 world.

## Performance

The module does no work between rolls. It runs once when a roll is configured and once when a chat card is drawn. Panel contents are built only when opened.

## What each panel explains

- Every number in the total, with its rule and source: ability modifier, proficiency (or "No proficiency" with the proficiencies the creature does have), Expertise, Rage, magic bonuses, item and feature bonuses, and effects.
- Numbers dnd5e passes without a label are matched to the 2024 Player's Handbook sources for that roll type, including two sources merged into one number (for example Strength +4 and Rage +2 shown as 6).
- Attacks: Hit or Miss against each target's Armor Class.
- Saves against a spell or ability: how the DC is built (8 + spellcasting modifier + Proficiency Bonus), Succeeded or Failed, and what the spell says happens. This also appears on the one-line save results inside spell cards.
- Damage: each target's Resistance, Immunity or Vulnerability to the damage type, its source, and the damage taken.

## GM to-do bar and effect check

Moved to Table Check in Roll Lessons 1.8.0: https://github.com/usedtp/table-check. With Table Check active, Roll Lessons adds one kind of item to Table Check's GM to-do bar: an effect that is turned off but would have changed a roll just made, such as Rage, with a Turn on button.

## Reports

Every breakdown ends with "Explanation wrong or unclear?" and two buttons.

- **Error**: a number, source or rule is wrong.
- **Unclear**: the explanation is hard to understand.

The report window lists the breakdown's lines. Tick the ones the report is about (optional), add a comment of up to 500 characters (optional), and click **Send report**. The comment is saved in this world's usedtp Logger log. The GM may share it with the Roll Lessons developer, so don't include real names or personal details.

Reports are delivered by usedtp Logger: it saves them in `Data/usedtp-logs/roll-lessons/`. If no GM is online, the report waits in the player's browser and is sent when a GM connects.

GM: open **Configure Settings**, **usedtp Logger**, **Open logs**. Filter by Roll Lessons and by report, read the marked lines, comment and the breakdown as the player saw it, and click **Show in chat** to jump to the roll. Mark reports Fixed or Won't fix there.

Panel rows Roll Lessons could not explain, and errors inside Roll Lessons, are logged to the same place.

## Roll log

The roll log is the dataset of every roll's breakdown. The GM's browser writes it to `Data/roll-lessons-logs/`. Each day has its own folder; each file holds the rolls of up to 30 seconds. If a write fails, the GM's browser tries again with longer waits (up to 30 minutes) and logs one error; what is waiting is written when the page closes. Nothing is deleted automatically: remove old day folders from the Data folder by hand. Reports are not in it (see Reports). There is no limit per day. Files from version 1.4.0 and earlier (`YYYY-MM-DD.json`) stay readable. Only the GM's browser writes, so the log only records rolls while a GM is logged in.

`qa/roll-lessons-review.js` (in the GitHub repository, not in the module zip) reads every roll log file and lists the rolls the module flagged itself (numbers matched without a dnd5e label, unaccounted totals, effects with no rule sentence, timing warnings), plus reports and panel issues saved in the roll log before 1.6.0. To run it, log in as a GM, press F12, open the Console, paste the whole file and press Enter.

## QA test

`qa/roll-lessons-bench.js` is the full bench, a developer tool that is not in the module zip: copy it from the GitHub repository and run it in a test world, not a live game. It creates a "Roll Lessons QA" actor folder, QA NPCs and a "Roll Lessons QA" scene (once, kept for the next run; delete them by hand when done), rolls every weapon and spell from your compendiums against QA targets, checks each breakdown against the Player's Handbook, and deletes only its own whispered test messages at the end. Its rolls are marked QA in the roll log, and the review skips them. Its "effects" phase adds and removes test effects on the QA NPCs (a Mind Sliver penalty, a formula skill bonus, Bless and Poisoned) to check sources, rule sentences, durations and timing warnings, and its "log" phase checks that its rolls were written to the roll log.

The live self-test (run by usedtp Logger after each update) checks every roll type on test actors it makes and removes. See README.md, Self-test.

## Troubleshooting

No panel appears:
1. Confirm the module is enabled in the world and Enable Roll Lessons is on.
2. Make a new roll. Old messages are not updated.
3. GM: open Configure Settings, usedtp Logger, Open logs, and filter by Roll Lessons.

To report a problem in the game, use the Error or Unclear button. To report one on GitHub:
1. In usedtp Logger's settings, turn on Log debug to file.
2. Make the roll that is wrong.
3. In usedtp Logger's Open logs, filter by Roll Lessons and click Export JSON.
4. Send that file with your Foundry and dnd5e versions.

Two other modules that change chat roll cards can hide the panel. Disable them one at a time to find the conflict.

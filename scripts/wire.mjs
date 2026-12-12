// Every hook Roll Lessons listens to, and its API. Used by the installed copy at init and by a dry run's branch copy.
import { MODULE_ID, cfg } from "./settings.mjs";
import { injectPanels, onRulesLoaded } from "./render.mjs";
import { logMessage, flushLog, LOG_DIR, isWriter, readAllLogs, listLogFiles } from "./log.mjs";
import { markUsed } from "./effects.mjs";
import { watchOff } from "./offeffects.mjs";
import { review } from "./review.mjs";
import { onHook } from "./copy.mjs";
import { onCombatUpdate, onUsage, onCombatEnd } from "./coach.mjs";
import { onPostBuildRollConfig, onPostRollConfiguration, onPreConfigureInitiative } from "./rollhooks.mjs";

let registered = false;

/** Add every listener once per copy. */
export function registerAll() {
  if (registered) return;
  registered = true;
  onHook("dnd5e.postBuildRollConfig", onPostBuildRollConfig);
  onHook("dnd5e.postRollConfiguration", onPostRollConfiguration);
  onHook("dnd5e.preConfigureInitiative", onPreConfigureInitiative);
  onHook("dnd5e.renderChatMessage", injectPanels);
  onHook("createChatMessage", logMessage);
  onHook("createChatMessage", message => { if (cfg.enabled) markUsed(message, isWriter); });
  onHook("createChatMessage", message => { if (message.isRoll) watchOff(message); });
  onHook(`${MODULE_ID}.rulesLoaded`, onRulesLoaded);
  onHook("updateCombat", onCombatUpdate);
  onHook("createChatMessage", onUsage);
  onHook("deleteCombat", onCombatEnd);
}

/** game.modules.get("roll-lessons").api */
export function makeApi() {
  return {
    flushLog, LOG_DIR, listLogFiles, readAllLogs,
    review: async ({ since } = {}) => review(await readAllLogs({ since }))
  };
}

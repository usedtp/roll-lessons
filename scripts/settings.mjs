export const MODULE_ID = "roll-lessons";

/** Cached setting values. Updated on change so hot paths never call game.settings.get. */
export const cfg = {
  enabled: true,
  visibility: "all",
  detail: "beginner",
  expanded: false,
  rollLog: true,
  hideZeroDamage: true,
  reportButtons: true,
  trueStrikeNote: true,
  heroicReminder: true,
  typedRolls: true,
  coachTips: true,
  coachSummary: true
};

/**
 * Register every setting. A dry run's branch copy passes onlyMissing, so the installed copy keeps its settings
 * (and their onChange) and only settings new in the branch are added.
 */
export function registerSettings(onRulesChange, { onlyMissing = false } = {}) {
  const reg = (key, data) => {
    if (onlyMissing && game.settings.settings?.has(`${MODULE_ID}.${key}`)) return;
    game.settings.register(MODULE_ID, key, {
      name: `ROLLLESSONS.settings.${key}.name`,
      hint: `ROLLLESSONS.settings.${key}.hint`,
      config: true,
      onChange: v => { if (key in cfg) cfg[key] = v; },
      ...data
    });
  };

  reg("enabled", { scope: "world", type: Boolean, default: true });
  reg("visibility", {
    scope: "world", type: String, default: "all",
    choices: { all: "ROLLLESSONS.settings.visibility.all", gm: "ROLLLESSONS.settings.visibility.gm" }
  });
  reg("detail", {
    scope: "client", type: String, default: "beginner",
    choices: { beginner: "ROLLLESSONS.settings.detail.beginner", advanced: "ROLLLESSONS.settings.detail.advanced" }
  });
  reg("expanded", { scope: "client", type: Boolean, default: false });
  reg("customRules", { scope: "world", type: String, default: "", onChange: () => onRulesChange?.() });
  reg("rollLog", { scope: "world", type: Boolean, default: true, restricted: true });
  reg("hideZeroDamage", { scope: "world", type: Boolean, default: true });
  reg("reportButtons", { scope: "world", type: Boolean, default: true });
  reg("trueStrikeNote", { scope: "world", type: Boolean, default: true });
  reg("heroicReminder", { scope: "world", type: Boolean, default: true });
  reg("typedRolls", { scope: "world", type: Boolean, default: true });
  reg("coachTips", { scope: "client", type: Boolean, default: true });
  reg("coachSummary", { scope: "world", type: Boolean, default: true, restricted: true });
}

/** Read all cached values. Called once settings storage is fully loaded. */
export function refreshSettings() {
  for (const key of Object.keys(cfg)) cfg[key] = game.settings.get(MODULE_ID, key);
}

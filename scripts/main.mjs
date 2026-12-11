import { MODULE_ID, cfg, registerSettings, refreshSettings } from "./settings.mjs";
import { RuleBook } from "./rules.mjs";
import { flushOnUnload } from "./log.mjs";
import { log } from "./diag.mjs";
import { suite } from "./selftest.mjs";
import { registerAll, makeApi } from "./wire.mjs";

Hooks.once("init", () => {
  registerSettings(() => RuleBook.load());
  registerAll();
  game.modules.get(MODULE_ID).api = makeApi();
  flushOnUnload();
});

// Start loading rule text as early as settings allow; panels wait for it (RuleBook.ready).
Hooks.once("setup", () => {
  refreshSettings();
  RuleBook.load();
});

Hooks.once("ready", () => {
  log().info("ready");
  if (game.system.id !== "dnd5e") {
    cfg.enabled = false;
    ui.notifications.warn(game.i18n.localize("ROLLLESSONS.warn.system"));
  }
  try {
    (game.modules.get("usedtp-logger")?.api ?? globalThis.UsedtpLogger)?.selfTest?.register(MODULE_ID, suite, { title: "Roll Lessons" });
  } catch (err) { log().error("self-test register", err); }
});

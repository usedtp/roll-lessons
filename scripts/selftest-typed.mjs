// Live self-test part "typed", run from selftest.mjs in the GM's browser: breakdowns for a typed roll and an
// inline roll on real Foundry cards. Nothing is posted to chat: the cards are rendered, never created.
import { isPlainRoll } from "./typed.mjs";

/** The panel's text with a space between elements: real textContent runs a row's value into its label ("+3Number"). */
export function words(node) {
  if (!node.children?.length) return node.textContent.replace(/\s+/g, " ").trim();
  return [...node.children].map(words).filter(Boolean).join(" ");
}

/** Render a card and read its typed or inline panel after opening it. */
async function read(msg, cls) {
  const html = await msg.renderHTML();
  const panel = html.querySelector(`.roll-lessons.${cls}`);
  if (!panel) return null;
  panel.open = true;
  await panel._rlFill?.();
  return {
    summary: panel.querySelector("summary")?.textContent.trim() ?? "",
    text: words(panel),
    total: Number(panel.querySelector(".rl-total .rl-value")?.textContent)
  };
}

export async function typed(t) {
  await t.step("a typed roll (2d20kh + 3) gets a panel with its dice, number and total", async () => {
    // Roll.create is what a typed /roll uses: in a dnd5e world it makes a dnd5e BasicRoll.
    const roll = await Roll.create("2d20kh + 3").evaluate();
    t.ok(isPlainRoll(roll), `a typed roll counts as plain (${roll.constructor.name})`);
    const p = await read(new ChatMessage.implementation({ rolls: [roll], type: "base" }), "rl-typed-panel");
    t.ok(p, "typed panel on the card");
    t.ok(/2d20kh: kept/.test(p?.text ?? ""), `kept and dropped dice (${p?.text ?? "none"})`);
    t.ok(/how Advantage works/.test(p?.text ?? ""), "Advantage named");
    t.ok(/\+3 Number in the formula/.test(p?.text ?? ""), "typed number row");
    t.equal(p?.total, roll.total, "panel total matches the roll");
  });

  await t.step("an inline roll ([[1d20 + 2]]) gets a panel named by its formula", async () => {
    const roll = await Roll.create("1d20 + 2").evaluate();
    const content = `<p>Test ${roll.toAnchor().outerHTML}</p>`;
    const p = await read(new ChatMessage.implementation({ content, type: "base" }), "rl-inline-panel");
    t.ok(p, `inline panel on the card (the anchor's data-roll was read: ${/data-roll/.test(content)})`);
    t.ok(/1d20 \+ 2/.test(p?.summary ?? ""), `summary names the formula (${p?.summary ?? "none"})`);
    t.equal(p?.total, roll.total, "panel total matches the roll");
  });

  await t.step("a dnd5e roll gets no typed panel", async () => {
    const roll = await new CONFIG.Dice.D20Roll("1d20 + 2").evaluate();
    const html = await new ChatMessage.implementation({ rolls: [roll], type: "base" }).renderHTML();
    t.equal(html.querySelectorAll(".rl-typed-panel").length, 0, "no typed panel");
  });
}

// Undoing card removals. Each removal shows a bar with Undo for a few
// seconds; its countdown pauses while the pointer rests on it. Ctrl+Z (Cmd+Z
// on a Mac) or U also undoes, and keeps working after the bar closes: each
// press puts back the active deck's latest removal not yet undone. The keys
// are left alone while a text field has focus, where they type or undo
// typing, and U while a dropdown has focus. The history lasts as long as the page.

import { activeDeck, type Removal, restoreCard } from "../deck.ts";
import * as store from "../store.ts";
import { byId } from "./dom.ts";

const HISTORY = 50; // removals kept for undoing

const bar = byId("undo");
const message = bar.querySelector("span")!;
const countdown = byId("undo-countdown");
const history: Removal[] = [];

export function offerUndo(removal: Removal) {
  history.push(removal);
  if (history.length > HISTORY) history.shift();
  const { quantity, name } = removal.entry;
  message.textContent = `Removed ${quantity}× ${name}${removal.board === "sideboard" ? " from the sideboard" : ""}`;
  bar.hidden = false;
  // Restart the countdown: its animation ending closes the bar.
  countdown.style.animation = "none";
  void countdown.offsetWidth;
  countdown.style.animation = "";
}

const hideBar = () => (bar.hidden = true);

// Puts back the active deck's latest removal, if it has one. Removals from
// other decks wait until their deck is active again.
async function undo() {
  hideBar();
  await store.update((state) => {
    const deckId = activeDeck(state)?.id;
    const index = history.findLastIndex((r) => r.deckId === deckId);
    if (index === -1) return;
    const [removal] = history.splice(index, 1);
    restoreCard(state, removal!);
  });
}

countdown.addEventListener("animationend", hideBar);
byId("undo-button").addEventListener("click", undo);
byId("undo-dismiss").addEventListener("click", hideBar);

// Whether a key press goes to a field that takes text. A dropdown takes
// letters, which pick an option, but has no use for Ctrl+Z.
function typing(target: EventTarget | null, command: boolean) {
  return (
    target instanceof HTMLTextAreaElement ||
    (target instanceof HTMLSelectElement && !command) ||
    (target instanceof HTMLInputElement && target.type !== "button") ||
    (target instanceof HTMLElement && target.isContentEditable)
  );
}

document.addEventListener("keydown", (event) => {
  const command = event.metaKey || event.ctrlKey;
  if (typing(event.target, command) || event.altKey || event.shiftKey) return;
  const key = event.key.toLowerCase();
  if ((command && key === "z") || (!command && key === "u")) {
    event.preventDefault();
    undo();
  }
});

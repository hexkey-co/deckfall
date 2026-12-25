// Undoing card removals and deck deletions. Each shows a bar with Undo for a
// few seconds; its countdown pauses while the pointer rests on it. Ctrl+Z
// (Cmd+Z on a Mac) or U also undoes, and keeps working after the bar closes:
// each press undoes the latest of the recently deleted deck and the active
// deck's card removals not yet undone. The keys are left alone while a text
// field has focus, where they type or undo typing, and U while a dropdown has
// focus.
//
// Card removals are remembered while the page is open; the deleted deck is
// saved with the decks (see deck.ts), so its undo survives closing the popup.

import {
  activeDeck,
  count,
  type DeletedDeck,
  deletedDeck,
  type Removal,
  restoreCard,
  restoreDeck,
} from "../deck.ts";
import * as store from "../store.ts";
import { cardCount } from "./cards.ts";
import { byId } from "./dom.ts";

const HISTORY = 50; // card removals kept for undoing

const bar = byId("undo");
const message = bar.querySelector("span")!;
const countdown = byId("undo-countdown");
const removals: { removal: Removal; at: number }[] = [];

function showBar(text: string) {
  message.textContent = text;
  bar.hidden = false;
  // Restart the countdown: its animation ending closes the bar.
  countdown.style.animation = "none";
  void countdown.offsetWidth;
  countdown.style.animation = "";
}

const hideBar = () => (bar.hidden = true);

export function offerUndo(removal: Removal) {
  removals.push({ removal, at: Date.now() });
  if (removals.length > HISTORY) removals.shift();
  const { quantity, name } = removal.entry;
  showBar(`Removed ${quantity}× ${name}${removal.board === "sideboard" ? " from the sideboard" : ""}`);
}

export function offerUndoDeletion({ deck }: DeletedDeck) {
  showBar(`Deleted "${deck.name}" (${cardCount(count(deck.cards))})`);
}

// Undoes the latest change that can be undone from here: the recently deleted
// deck, or a removal from the active deck. Removals from other decks wait
// until their deck is active again.
async function undo() {
  hideBar();
  await store.update((state) => {
    const deckId = activeDeck(state)?.id;
    const index = removals.findLastIndex((r) => r.removal.deckId === deckId);
    const latest = removals[index];
    const deleted = deletedDeck(state);
    if (deleted && (!latest || deleted.deletedAt >= latest.at)) restoreDeck(state);
    else if (latest) {
      removals.splice(index, 1);
      restoreCard(state, latest.removal);
    }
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

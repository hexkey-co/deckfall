// The header's deck controls: switching, creating, renaming, and deleting
// decks.

import { activeDeck, createDeck, deleteDeck, renameDeck, setActiveDeck } from "../deck.js";
import * as store from "../store.js";
import { clearFilter } from "./list.js";

const header = document.querySelector("header");
const deckSelect = document.getElementById("deck-select");
const renameButton = document.getElementById("rename-deck");
const deleteButton = document.getElementById("delete-deck");
const renameForm = document.getElementById("rename-form");
const renameInput = document.getElementById("rename-input");
const newDeckDialog = document.getElementById("new-deck-dialog");
const newDeckForm = document.getElementById("new-deck-form");
const newDeckName = document.getElementById("new-deck-name");

export function renderDecks(state) {
  deckSelect.replaceChildren(
    ...state.decks.map((d) => new Option(d.name, d.id, false, d.id === state.activeDeckId)),
  );
  deckSelect.disabled = renameButton.disabled = deleteButton.disabled = !activeDeck(state);
}

deckSelect.addEventListener("change", () => {
  // Each deck starts unfiltered.
  clearFilter();
  store.update((s) => setActiveDeck(s, deckSelect.value));
});

// Renaming swaps the deck selector for a text field until saved or cancelled.
function showRename(renaming) {
  header.hidden = renaming;
  renameForm.hidden = !renaming;
}

renameButton.addEventListener("click", async () => {
  const deck = activeDeck(await store.load());
  if (!deck) return;
  renameInput.value = deck.name;
  showRename(true);
  renameInput.select();
});

renameForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const name = renameInput.value.trim();
  const deckId = deckSelect.value;
  if (name) await store.update((s) => renameDeck(s, deckId, name));
  showRename(false);
});

document.getElementById("rename-cancel").addEventListener("click", () => showRename(false));
renameInput.addEventListener("keydown", (event) => {
  if (event.key === "Escape") {
    event.preventDefault(); // Keep the popup open.
    showRename(false);
  }
});

deleteButton.addEventListener("click", async () => {
  const deck = activeDeck(await store.load());
  if (deck && confirm(`Delete "${deck.name}"?`)) store.update((s) => deleteDeck(s, deck.id));
});

// "+ New" asks for a name in a dialog; creating the deck makes it active.
document.getElementById("new-deck").addEventListener("click", () => {
  newDeckForm.reset();
  newDeckDialog.showModal();
  newDeckName.focus();
});

newDeckForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const name = newDeckName.value.trim();
  if (!name) return;
  await store.update((s) => createDeck(s, name));
  newDeckDialog.close();
});

document.getElementById("new-deck-cancel").addEventListener("click", () => newDeckDialog.close());
newDeckDialog.addEventListener("keydown", (event) => {
  if (event.key === "Escape") {
    event.preventDefault(); // Close the dialog, not the popup.
    newDeckDialog.close();
  }
});

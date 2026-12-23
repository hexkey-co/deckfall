// The header's deck controls: switching, creating, renaming, and deleting
// decks.

import { activeDeck, createDeck, deleteDeck, renameDeck, setActiveDeck, type State } from "../deck.ts";
import * as store from "../store.ts";
import { byId } from "./dom.ts";
import { clearFilter } from "./list.ts";

const header = document.querySelector("header")!;
const deckSelect = byId<HTMLSelectElement>("deck-select");
const renameButton = byId<HTMLButtonElement>("rename-deck");
const deleteButton = byId<HTMLButtonElement>("delete-deck");
const renameForm = byId<HTMLFormElement>("rename-form");
const renameInput = byId<HTMLInputElement>("rename-input");
const newDeckDialog = byId<HTMLDialogElement>("new-deck-dialog");
const newDeckForm = byId<HTMLFormElement>("new-deck-form");
const newDeckName = byId<HTMLInputElement>("new-deck-name");

export function renderDecks(state: State) {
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
function showRename(renaming: boolean) {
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

byId("rename-cancel").addEventListener("click", () => showRename(false));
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
byId("new-deck").addEventListener("click", () => {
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

byId("new-deck-cancel").addEventListener("click", () => newDeckDialog.close());
newDeckDialog.addEventListener("keydown", (event) => {
  if (event.key === "Escape") {
    event.preventDefault(); // Close the dialog, not the popup.
    newDeckDialog.close();
  }
});

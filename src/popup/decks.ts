// The header's deck controls: switching, creating, renaming, and deleting
// decks, and the format the active deck is built for.

import { activeDeck, createDeck, deleteDeck, renameDeck, setActiveDeck, setFormat, type State } from "../deck.ts";
import { FORMATS, formatName, illegalCards } from "../formats.ts";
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
const formatSelect = byId<HTMLSelectElement>("format");
const formatIssues = byId("format-issues");

formatSelect.append(new Option("None", ""), ...Object.entries(FORMATS).map(([key, name]) => new Option(name, key)));

export function renderDecks(state: State) {
  deckSelect.replaceChildren(
    ...state.decks.map((d) => new Option(d.name, d.id, false, d.id === state.activeDeckId)),
  );
  const deck = activeDeck(state);
  deckSelect.disabled = renameButton.disabled = deleteButton.disabled = formatSelect.disabled = !deck;

  formatSelect.value = deck?.format ?? "";
  // A card on both boards counts once.
  const illegal = deck?.format ? new Set(illegalCards(deck).map((c) => c.name)).size : 0;
  formatIssues.hidden = illegal === 0;
  formatIssues.textContent = `${illegal} ${illegal === 1 ? "card" : "cards"} not legal in ${formatName(deck?.format ?? "")}`;
}

formatSelect.addEventListener("change", () => {
  const deckId = deckSelect.value;
  store.update((s) => setFormat(s, deckId, formatSelect.value || null));
});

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

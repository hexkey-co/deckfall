// Export copies the active deck to the clipboard as a deck list. Import
// creates a deck from a pasted list and Extend adds a pasted list's cards to
// the active deck; both look each card up on Scryfall and share one form.
// All three report in the status line under the form.

import { activeDeck, allCards, count, type Entry, extendDeck, importDeck, type State } from "../deck.ts";
import { formatDeckList, parseDeckList } from "../decklist.ts";
import { findCard } from "../scryfall.ts";
import * as store from "../store.ts";
import { cardCount } from "./cards.ts";
import { byId } from "./dom.ts";

const exportButton = byId<HTMLButtonElement>("export-deck");
const extendButton = byId<HTMLButtonElement>("extend-deck");
const importForm = byId<HTMLFormElement>("import-form");
const importText = byId<HTMLTextAreaElement>("import-text");
const importName = byId<HTMLInputElement>("import-name");
const importStatus = byId("import-status");
const submitButton = importForm.querySelector<HTMLButtonElement>("button[type=submit]")!;

// The deck Extend adds to, or null while the form imports a new deck.
let extending: { id: string; name: string } | null = null;

export function renderImportExport(state: State) {
  const deck = activeDeck(state);
  exportButton.disabled = !deck || allCards(deck).length === 0;
  extendButton.disabled = !deck;
  // Switching or deleting the deck being extended closes the form.
  if (extending && extending.id !== deck?.id) closeForm();
}

function openForm(deck: { id: string; name: string } | null) {
  extending = deck;
  importName.hidden = deck !== null;
  submitButton.textContent = deck ? `Add to "${deck.name}"` : "Import";
  importForm.hidden = false;
  importText.focus();
}

function closeForm() {
  extending = null;
  importForm.hidden = true;
  importForm.reset();
}

function showStatus(message: string, failed = false) {
  importStatus.hidden = !message;
  importStatus.classList.toggle("failed", failed);
  importStatus.querySelector("span")!.textContent = message;
}
importStatus.querySelector("button")!.addEventListener("click", () => showStatus(""));

// "60 cards and 15 in the sideboard", or "60 cards" without a sideboard.
function describeCounts(main: number, side: number) {
  return cardCount(main) + (side ? ` and ${side} in the sideboard` : "");
}

exportButton.addEventListener("click", async () => {
  const deck = activeDeck(await store.load());
  if (!deck) return;
  try {
    await navigator.clipboard.writeText(formatDeckList(deck));
    showStatus(`Copied ${describeCounts(count(deck.cards), count(deck.sideboard ?? []))} from "${deck.name}" to the clipboard.`);
  } catch {
    showStatus("Could not copy to the clipboard.", true);
  }
});

byId("import-deck").addEventListener("click", () => openForm(null));
extendButton.addEventListener("click", async () => openForm(activeDeck(await store.load())));
byId("import-cancel").addEventListener("click", closeForm);

importForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const entries = parseDeckList(importText.value);
  if (entries.length === 0) {
    showStatus("No cards found in that list.", true);
    return;
  }

  const target = extending;
  submitButton.disabled = true;
  showStatus(`Looking up ${cardCount(entries.length)} on Scryfall…`);
  // Entries merge by Scryfall's name within each board, so "Delver of
  // Secrets" and its full two-faced name become one entry.
  const boards = { cards: new Map<string, Entry>(), sideboard: new Map<string, Entry>() };
  const notFound: string[] = [];
  try {
    for (const entry of entries) {
      const card = await findCard(entry.name);
      const merged = boards[entry.board];
      if (!card) notFound.push(entry.name);
      else {
        const existing = merged.get(card.name);
        if (existing) existing.quantity += entry.quantity;
        else merged.set(card.name, { ...card, quantity: entry.quantity });
      }
      // Scryfall asks for 50 to 100 ms between requests.
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
  } catch {
    showStatus(`Could not reach Scryfall. Nothing was ${target ? "added" : "imported"}.`, true);
    return;
  } finally {
    submitButton.disabled = false;
  }

  const cards = [...boards.cards.values()];
  const sideboard = [...boards.sideboard.values()];
  if (cards.length + sideboard.length === 0) {
    showStatus(`None of these cards are on Scryfall: ${notFound.join(", ")}.`, true);
    return;
  }
  const counts = describeCounts(count(cards), count(sideboard));
  const missing = notFound.length ? ` Could not find: ${notFound.join(", ")}.` : "";
  if (target) {
    await store.update((s) => extendDeck(s, target.id, cards, sideboard));
    showStatus(`Added ${counts} to "${target.name}".${missing}`, notFound.length > 0);
  } else {
    const name = importName.value.trim() || "Imported deck";
    await store.update((s) => importDeck(s, name, cards, sideboard));
    showStatus(`Imported ${counts} into "${name}".${missing}`, notFound.length > 0);
  }
  closeForm();
});

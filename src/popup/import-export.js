// Export copies the active deck to the clipboard as a deck list; import
// creates a deck from a pasted list, looking each card up on Scryfall. Both
// report in the status line under the import form.

import { activeDeck, allCards, count, importDeck } from "../deck.js";
import { formatDeckList, parseDeckList } from "../decklist.js";
import { findCard } from "../scryfall.js";
import * as store from "../store.js";
import { cardCount } from "./cards.js";

const exportButton = document.getElementById("export-deck");
const importForm = document.getElementById("import-form");
const importText = document.getElementById("import-text");
const importName = document.getElementById("import-name");
const importStatus = document.getElementById("import-status");

export function renderImportExport(state) {
  const deck = activeDeck(state);
  exportButton.disabled = !deck || allCards(deck).length === 0;
}

function showStatus(message, failed = false) {
  importStatus.hidden = !message;
  importStatus.classList.toggle("failed", failed);
  importStatus.querySelector("span").textContent = message;
}
importStatus.querySelector("button").addEventListener("click", () => showStatus(""));

// "60 cards and 15 in the sideboard", or "60 cards" without a sideboard.
function describeCounts(main, side) {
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

document.getElementById("import-deck").addEventListener("click", () => {
  importForm.hidden = false;
  importText.focus();
});

document.getElementById("import-cancel").addEventListener("click", () => {
  importForm.hidden = true;
  importForm.reset();
});

importForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const entries = parseDeckList(importText.value);
  if (entries.length === 0) {
    showStatus("No cards found in that list.", true);
    return;
  }

  const submit = importForm.querySelector("button[type=submit]");
  submit.disabled = true;
  showStatus(`Looking up ${cardCount(entries.length)} on Scryfall…`);
  // Entries merge by Scryfall's name within each board, so "Delver of
  // Secrets" and its full two-faced name become one entry.
  const boards = { cards: new Map(), sideboard: new Map() };
  const notFound = [];
  try {
    for (const entry of entries) {
      const card = await findCard(entry.name);
      const merged = boards[entry.board];
      if (!card) notFound.push(entry.name);
      else if (merged.has(card.name)) merged.get(card.name).quantity += entry.quantity;
      else merged.set(card.name, { ...card, quantity: entry.quantity });
      // Scryfall asks for 50 to 100 ms between requests.
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
  } catch {
    showStatus("Could not reach Scryfall. Nothing was imported.", true);
    return;
  } finally {
    submit.disabled = false;
  }

  const cards = [...boards.cards.values()];
  const sideboard = [...boards.sideboard.values()];
  if (cards.length + sideboard.length === 0) {
    showStatus(`None of these cards are on Scryfall: ${notFound.join(", ")}.`, true);
    return;
  }
  const name = importName.value.trim() || "Imported deck";
  await store.update((s) => importDeck(s, name, cards, sideboard));
  importForm.hidden = true;
  importForm.reset();
  showStatus(
    `Imported ${describeCounts(count(cards), count(sideboard))} into "${name}".` +
      (notFound.length ? ` Could not find: ${notFound.join(", ")}.` : ""),
    notFound.length > 0,
  );
});

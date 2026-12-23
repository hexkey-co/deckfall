// Export copies the active deck to the clipboard as a deck list; import
// creates a deck from a pasted list, looking each card up on Scryfall. Both
// report in the status line under the import form.

import { activeDeck, allCards, count, type Entry, importDeck, type State } from "../deck.ts";
import { formatDeckList, parseDeckList } from "../decklist.ts";
import { findCard } from "../scryfall.ts";
import * as store from "../store.ts";
import { cardCount } from "./cards.ts";
import { byId } from "./dom.ts";

const exportButton = byId<HTMLButtonElement>("export-deck");
const importForm = byId<HTMLFormElement>("import-form");
const importText = byId<HTMLTextAreaElement>("import-text");
const importName = byId<HTMLInputElement>("import-name");
const importStatus = byId("import-status");

export function renderImportExport(state: State) {
  const deck = activeDeck(state);
  exportButton.disabled = !deck || allCards(deck).length === 0;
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

byId("import-deck").addEventListener("click", () => {
  importForm.hidden = false;
  importText.focus();
});

byId("import-cancel").addEventListener("click", () => {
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

  const submit = importForm.querySelector<HTMLButtonElement>("button[type=submit]")!;
  submit.disabled = true;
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

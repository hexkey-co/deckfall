// Fetches card details from Scryfall and records the fetch's progress and
// result for the deck view to show. It runs here rather than in the deck view
// so that closing the popup does not cut a fetch short.
//
// Each time the extension loads, it fetches the details saved cards lack, such
// as cards added before Deckfall stored them or while Scryfall was
// unreachable. The deck view asks for the same fetch again ("retry") or for
// fresh details of every card in the active deck ("refresh").
//
// Pages of other sites ask it to import a deck list as a new deck (an
// ImportRequest), since its lookups on Scryfall outlive the page. Imports save
// their cards without prices and ask for this fetch ("retry") to add them.

import { activeDeck, allCards, type Card, count, importDeck, lacksDetails, setDetails } from "./deck.ts";
import { forFormat, parseDeckList } from "./decklist.ts";
import { fetchDetails, lookUpList } from "./scryfall.ts";
import * as store from "./store.ts";

async function fetchFor(cards: Card[]) {
  const ids = [...new Set(cards.map((c) => c.id))];
  if (ids.length === 0) {
    // Nothing to fetch, so clear any result left from an earlier fetch.
    await store.setFetchStatus(null);
    return;
  }

  await store.setFetchStatus({ state: "fetching", total: ids.length, failed: 0 });
  const found = await fetchDetails(ids);
  if (found.size > 0) await store.update((s) => setDetails(s, found));

  const failed = ids.length - found.size;
  await store.setFetchStatus({ state: failed ? "failed" : "done", total: ids.length, failed });
}

async function fillMissingDetails() {
  const state = await store.load();
  await fetchFor(state.decks.flatMap(allCards).filter(lacksDetails));
}

async function refreshActiveDeck() {
  const deck = activeDeck(await store.load());
  if (deck) await fetchFor(allCards(deck));
}

chrome.runtime.onStartup.addListener(fillMissingDetails);
chrome.runtime.onInstalled.addListener(fillMissingDetails);
// A deck list to import as a new, active deck, with the format the list's
// site gives (Scryfall's key, such as "commander") or null.
export interface ImportRequest {
  type: "import";
  name: string;
  format: string | null;
  list: string;
}

// How many cards the import added to each board and the names Scryfall does
// not know, or why nothing was imported.
export type ImportResult = { cards: number; sideboard: number; notFound: string[] } | { error: string };

async function importList({ name, format, list }: ImportRequest): Promise<ImportResult> {
  const entries = forFormat(parseDeckList(list), format);
  if (entries.length === 0) return { error: "No cards found in that list." };
  let found: Awaited<ReturnType<typeof lookUpList>>;
  try {
    found = await lookUpList(entries);
  } catch {
    return { error: "Could not reach Scryfall. Nothing was imported." };
  }
  const { cards, sideboard, notFound } = found;
  if (cards.length + sideboard.length === 0) return { error: "None of these cards are on Scryfall." };
  await store.update((s) => importDeck(s, name, cards, sideboard, format));
  fillMissingDetails(); // the prices, which the lookups leave out
  return { cards: count(cards), sideboard: count(sideboard), notFound };
}

chrome.runtime.onMessage.addListener((message, _sender, respond) => {
  if (message === "retry") fillMissingDetails();
  if (message === "refresh") refreshActiveDeck();
  if (message?.type === "import") {
    importList(message as ImportRequest).then(respond);
    return true; // respond comes later
  }
});

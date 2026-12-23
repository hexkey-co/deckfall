// Fetches card details from Scryfall and records the fetch's progress and
// result for the deck view to show. It runs here rather than in the deck view
// so that closing the popup does not cut a fetch short.
//
// Each time the extension loads, it fetches the details saved cards lack, such
// as cards added before Deckfall stored them or while Scryfall was
// unreachable. The deck view asks for the same fetch again ("retry") or for
// fresh details of every card in the active deck ("refresh").

import { activeDeck, allCards, type Card, lacksDetails, setDetails } from "./deck.ts";
import { fetchDetails } from "./scryfall.ts";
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
chrome.runtime.onMessage.addListener((message) => {
  if (message === "retry") fillMissingDetails();
  if (message === "refresh") refreshActiveDeck();
});

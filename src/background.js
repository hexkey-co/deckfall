// Each time the extension loads, fetch details that saved cards lack, such as
// cards added before Deckfall stored them or while Scryfall was unreachable.
// The deck view shows the fetch's progress and result.

async function fillMissingDetails() {
  const state = await DeckStore.load();
  const cards = state.decks.flatMap(DeckStore.allCards).filter(DeckStore.lacksDetails);
  const missing = [...new Set(cards.map((c) => c.id))];
  if (missing.length === 0) {
    // Nothing to fetch, so clear any result left from an earlier load.
    await DeckStore.setFetchStatus(null);
    return;
  }

  await DeckStore.setFetchStatus({ state: "fetching", total: missing.length, failed: 0 });
  const found = await DeckStore.fetchDetails(missing);
  if (found.size > 0) await DeckStore.setDetails(found);

  const failed = missing.length - found.size;
  await DeckStore.setFetchStatus({ state: failed ? "failed" : "done", total: missing.length, failed });
}

chrome.runtime.onStartup.addListener(fillMissingDetails);
chrome.runtime.onInstalled.addListener(fillMissingDetails);

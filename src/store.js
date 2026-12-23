// Saves the deck state (see deck.js) in storage.local, where the Scryfall
// buttons, the deck view, and the background script all read and change it.
// Also keeps the background fetch's status for the deck view to show.

import { emptyState } from "./deck.js";

const KEY = "deckfall";
const STATUS_KEY = "deckfall.fetchStatus";

export async function load() {
  const stored = await chrome.storage.local.get(KEY);
  return stored[KEY] ?? emptyState();
}

// Applies a change, such as (s) => addCard(s, card), and saves the result.
// The read, change, and write run under a lock, so the popup, the sidebar, and
// the Scryfall buttons cannot overwrite each other's changes.
export function update(change) {
  return navigator.locks.request(KEY, async () => {
    const state = await load();
    change(state);
    await chrome.storage.local.set({ [KEY]: state });
    return state;
  });
}

// Calls listener with the new state whenever any page saves it.
export function onChange(listener) {
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === "local" && KEY in changes) listener(changes[KEY].newValue ?? emptyState());
  });
}

// The background fetch of card details:
// { state: "fetching" | "done" | "failed", total, failed }, or null when there
// is nothing to show.
export async function loadFetchStatus() {
  return (await chrome.storage.local.get(STATUS_KEY))[STATUS_KEY] ?? null;
}

export function setFetchStatus(status) {
  return status ? chrome.storage.local.set({ [STATUS_KEY]: status }) : chrome.storage.local.remove(STATUS_KEY);
}

export function onFetchStatusChange(listener) {
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === "local" && STATUS_KEY in changes) listener(changes[STATUS_KEY].newValue ?? null);
  });
}

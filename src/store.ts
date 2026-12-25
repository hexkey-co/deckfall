// Saves the deck state (see deck.ts) in storage.local, where the Scryfall
// buttons, the deck view, and the background script all read and change it.
// Also keeps the background fetch's status for the deck view to show.

import { emptyState, type State } from "./deck.ts";

const KEY = "deckfall";
const STATUS_KEY = "deckfall.fetchStatus";

// The background fetch of card details; failed counts the cards Scryfall did
// not return.
export interface FetchStatus {
  state: "fetching" | "done" | "failed";
  total: number;
  failed: number;
}

export async function load(): Promise<State> {
  const stored = await chrome.storage.local.get(KEY);
  return (stored[KEY] as State | undefined) ?? emptyState();
}

// Applies a change, such as (s) => addCard(s, card), saves the state, and
// returns what the change returned.
//
// Each read, change, and write waits for the page's earlier ones, so two
// quick clicks cannot overwrite each other's changes. Extension pages, such
// as the popup and the sidebar, also share a lock. Scryfall's pages cannot
// join it: locks belong to one origin, and Firefox does not let a content
// script's work hold one.
let queue: Promise<unknown> = Promise.resolve();
const extensionPage = location.protocol.endsWith("-extension:");

export function update<T>(change: (state: State) => T): Promise<T> {
  const apply = async () => {
    const state = await load();
    const result = change(state);
    await chrome.storage.local.set({ [KEY]: state });
    return result;
  };
  const run = () => (extensionPage ? navigator.locks.request(KEY, apply) : apply());
  const result = queue.then(run, run);
  queue = result.catch(() => {});
  return result;
}

// Calls listener with the new state whenever any page saves it.
export function onChange(listener: (state: State) => void) {
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === "local" && KEY in changes) listener((changes[KEY].newValue as State | undefined) ?? emptyState());
  });
}

// The background fetch's status, or null when there is nothing to show.
export async function loadFetchStatus(): Promise<FetchStatus | null> {
  return ((await chrome.storage.local.get(STATUS_KEY))[STATUS_KEY] as FetchStatus | undefined) ?? null;
}

export function setFetchStatus(status: FetchStatus | null) {
  return status ? chrome.storage.local.set({ [STATUS_KEY]: status }) : chrome.storage.local.remove(STATUS_KEY);
}

export function onFetchStatusChange(listener: (status: FetchStatus | null) => void) {
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === "local" && STATUS_KEY in changes) listener((changes[STATUS_KEY].newValue as FetchStatus | undefined) ?? null);
  });
}

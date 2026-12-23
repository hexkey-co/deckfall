// The deck view, which serves both the toolbar popup and the side panel
// (popup.html?panel). It renders the saved state and renders again whenever
// any page changes it.

import { activeDeck, allCards, emptyState, type State } from "../deck.js";
import * as store from "../store.js";
import { renderDecks } from "./decks.js";
import { renderFetchStatus } from "./fetch-status.js";
import { renderImportExport } from "./import-export.js";
import { renderList } from "./list.js";

document.body.classList.toggle("panel", new URLSearchParams(location.search).has("panel"));

let state = emptyState();
let fetchStatus: store.FetchStatus | null = null;

function showFetchStatus() {
  const deck = activeDeck(state);
  renderFetchStatus(fetchStatus, deck !== null && allCards(deck).length > 0);
}

function setState(next: State) {
  state = next;
  renderDecks(state);
  renderImportExport(state);
  renderList(state);
  showFetchStatus();
}

function setFetchStatus(next: store.FetchStatus | null) {
  fetchStatus = next;
  showFetchStatus();
}

store.load().then(setState);
store.onChange(setState);
store.loadFetchStatus().then(setFetchStatus);
store.onFetchStatusChange(setFetchStatus);

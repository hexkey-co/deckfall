// The deck view, which serves both the toolbar popup and the side panel
// (popup.html?panel). It renders the saved state and renders again whenever
// any page changes it.

import { activeDeck, allCards, emptyState } from "../deck.js";
import * as store from "../store.js";
import { renderDecks } from "./decks.js";
import { renderFetchStatus } from "./fetch-status.js";
import { renderImportExport } from "./import-export.js";
import { renderList } from "./list.js";

document.body.classList.toggle("panel", new URLSearchParams(location.search).has("panel"));

let state = emptyState();
let fetchStatus = null;

function showFetchStatus() {
  const deck = activeDeck(state);
  renderFetchStatus(fetchStatus, Boolean(deck) && allCards(deck).length > 0);
}

function setState(next) {
  state = next;
  renderDecks(state);
  renderImportExport(state);
  renderList(state);
  showFetchStatus();
}

function setFetchStatus(next) {
  fetchStatus = next;
  showFetchStatus();
}

store.load().then(setState);
store.onChange(setState);
store.loadFetchStatus().then(setFetchStatus);
store.onFetchStatusChange(setFetchStatus);

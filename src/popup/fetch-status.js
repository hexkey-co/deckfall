// The banner that follows the background script's fetch of card details, with
// Retry after a failure, and the Refresh button that fetches the active deck's
// details again. The background script does the fetching, so it finishes even
// if the popup closes.

import * as store from "../store.js";
import { cardCount } from "./cards.js";

const banner = document.getElementById("fetch-status");
const retryButton = document.getElementById("retry-fetch");
const dismissButton = document.getElementById("dismiss-fetch");
const refreshButton = document.getElementById("refresh-deck");

// Shows a fetch status from store.loadFetchStatus. Refresh needs a deck with
// cards and waits for a running fetch to finish.
export function renderFetchStatus(status, deckHasCards) {
  const fetching = status?.state === "fetching";
  refreshButton.disabled = fetching || !deckHasCards;
  banner.hidden = !status;
  if (!status) return;
  banner.classList.toggle("failed", status.state === "failed");
  banner.querySelector("span").textContent = {
    fetching: `Fetching details for ${cardCount(status.total)} from Scryfall…`,
    done: `Updated details for ${cardCount(status.total)}.`,
    failed: `Could not get details for ${cardCount(status.failed)} from Scryfall.`,
  }[status.state];
  retryButton.hidden = status.state !== "failed";
  dismissButton.hidden = fetching;
}

retryButton.addEventListener("click", () => chrome.runtime.sendMessage("retry"));
refreshButton.addEventListener("click", () => chrome.runtime.sendMessage("refresh"));
dismissButton.addEventListener("click", () => store.setFetchStatus(null));

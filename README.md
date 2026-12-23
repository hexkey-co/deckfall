# Deckfall

A browser extension for building Magic decks while you search [Scryfall](https://scryfall.com).
Each card on Scryfall gets a **+** button that adds one copy to the active deck.
The toolbar popup creates, switches, and deletes decks, and removes cards from them.

The same view also opens as a panel next to the page:

- **Firefox**: pick Deckfall in Firefox's sidebar (View → Sidebar, or the sidebar button), or bind a shortcut
  at `about:addons` → ⚙ → *Manage Extension Shortcuts*.
- **Chrome**: open the side panel (the side panel button in the toolbar) and pick Deckfall from its menu.

Decks are stored locally in the browser (`storage.local`). Deck legality is not checked.

Works in Firefox 142+ and Chromium browsers (Chrome, Edge, Brave).

## Load it for development

- **Firefox**: open `about:debugging#/runtime/this-firefox`, click *Load Temporary Add-on…*, and pick `manifest.json`.
  Firefox runs the source folder as is.
- **Chrome**: run `./build-chrome.sh` (needs `jq`), then open `chrome://extensions`, turn on *Developer mode*,
  click *Load unpacked*, and pick `dist/chrome`. Run the script again after each change, then click the
  extension's reload button.

`manifest.json` targets Firefox. The script derives Chrome's manifest from it, swapping Firefox's background
scripts and sidebar for a service worker and Chrome's side panel.

`npx web-ext lint` checks the Firefox extension against Firefox's rules; `web-ext-config.mjs` keeps the Chrome-only files out of it.

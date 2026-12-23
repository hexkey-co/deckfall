# Deckfall

A browser extension for building Magic decks while you search [Scryfall](https://scryfall.com).
Each card on Scryfall gets a **+** button that adds one copy to the active deck.
The toolbar popup creates, switches, and deletes decks, and removes cards from them.

In Firefox the same view also opens as a sidebar next to the page. Pick Deckfall in Firefox's sidebar
(View → Sidebar, or the sidebar button), or bind a shortcut at `about:addons` → ⚙ → *Manage Extension Shortcuts*.

Decks are stored locally in the browser (`storage.local`). Deck legality is not checked.

Works in Firefox 142+ and Chromium browsers (Chrome, Edge, Brave). No build step.

## Load it for development

- **Firefox**: open `about:debugging#/runtime/this-firefox`, click *Load Temporary Add-on…*, and pick `manifest.json`.
- **Chrome**: open `chrome://extensions`, turn on *Developer mode*, click *Load unpacked*, and pick this folder.

`npx web-ext lint` checks the manifest against Firefox's rules.

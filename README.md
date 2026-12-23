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

Run `npm install` once, then `npm run build`, which writes `dist/firefox` and `dist/chrome`.
`npm run watch` builds again on every change.

- **Firefox**: open `about:debugging#/runtime/this-firefox`, click *Load Temporary Add-on…*, and pick
  `dist/firefox/manifest.json`. Click *Reload* there after each build.
- **Chrome**: open `chrome://extensions`, turn on *Developer mode*, click *Load unpacked*, and pick `dist/chrome`.
  Click the extension's reload button after each build.

`src/manifest.json` targets Firefox. The build derives Chrome's manifest from it, swapping Firefox's background
scripts and sidebar for a service worker and Chrome's side panel.

`npm test` runs the unit tests for deck changes, deck lists, categories, sorting, and the filter, using
Node's test runner on the TypeScript source.

`npm run test:browser` builds, then drives the extension in real Firefox and Chrome against live Scryfall with
Selenium: the Scryfall buttons, the deck view, import, and the background fetch. It needs Firefox installed;
Selenium downloads the drivers and Chrome for Testing on first run. Set `HEADED=1` to watch. A Scryfall outage
or page change can fail it with no change to Deckfall, so it is separate from `npm test`.

The source is TypeScript. `npm run typecheck` checks the types; `npm run lint` checks the types, builds, and
checks the Firefox extension against Firefox's rules.

On GitHub, CI (`.github/workflows/ci.yml`) runs `npm test` and `npm run lint` on every push and pull request.
The browser tests (`.github/workflows/browser.yml`) run nightly and from the Actions tab's *Run workflow* button.
The scripts need Node 22.18 or newer, which runs TypeScript directly.

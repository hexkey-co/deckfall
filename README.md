# Deckfall

A browser extension for building Magic decks while you search [Scryfall](https://scryfall.com).

- Every card on Scryfall gets two buttons over its image: **+** adds a copy to the active deck, **+ SB** to its
  sideboard. Hovering a button shows which deck it adds to, and its badge shows how many copies the deck holds.
- The deck view, in the toolbar popup or a panel beside the page, lists the active deck by category (creatures,
  lands, instants, and so on) with mana costs, sorted by name or mana cost in either direction. Each row adds or
  removes a copy, moves one between the main deck and the sideboard, or removes the card. Resting on a card's
  name shows its image, and a filter box narrows the list by name or type.
- Removing a card, with × or by lowering its last copy, shows an **Undo** bar for six seconds (paused while the
  pointer rests on it). Deleting a deck works the same way, without a confirmation. Ctrl+Z, Cmd+Z, or U undo
  too, also after the bar closes: each press undoes the latest of the active deck's removals and the last deleted
  deck. The keys are left alone while a text field has focus. The last deleted deck stays saved for a day, so its
  undo survives closing the popup.
- Decks are created, renamed, deleted, and switched from the header. **Export** copies a deck as a list
  (`4 Lightning Bolt`, then the sideboard) and **Import** creates one from a pasted list in Arena, MTGO,
  Moxfield, or Archidekt format. **Extend** reads a list the same way but adds its cards to the active deck.
- Each deck can name its format (Commander, Modern, Pauper, and the rest Scryfall tracks). Cards the format bans
  or never allowed get a red row, with the reason on hover, and the count shows beside the format. So do cards
  over the format's copy limit: four in constructed formats, counting the sideboard, and one for restricted
  cards; one in Commander and other singleton formats, which have no sideboard, so cards there are only being
  considered and only bans apply to them. Basic lands have no limit, and cards like Relentless Rats or Seven
  Dwarves allow what their text says.
- Commander decks badge Commander's Game Changers with **GC** and count them beside the format, since the
  brackets limit them: none in brackets 1 and 2, three in bracket 3, six in bracket 4.
- The **🛒** button turns on the purchase list: each row gets a ring for the copies you own. A click marks one more
  copy, and holding it marks them all. Prices show while it is on, each row pricing the copies left to buy, and a
  bar shows how many copies are left and their cost, can hide the cards you own, and copies the rest as a list.
- On MTGGoldfish deck pages, **Add to Deckfall** beside Download imports the deck as a new deck, with its name
  and format; Commander decks keep their commander in the main deck.
- A mana curve under the list counts the main deck's spells at each mana value, 0 to 7+, with their average.
- The **$** button shows the deck's estimated cost at TCGplayer (dollars), Cardmarket (euros), or Cardhoarder
  (MTGO tickets), using each card's cheapest printing from Scryfall's daily prices, and what each row's copies
  cost. Prices stay hidden until it is pressed.
- Card details come from Scryfall's API. Cards added while it was unreachable get their details the next time
  the browser starts, or from **Retry**; **Refresh** fetches the active deck's details again.

Decks are stored locally in the browser (`storage.local`). Deck legality is not checked.

Works in Firefox 142+ and Chromium browsers (Chrome, Edge, Brave).

## Open the deck view beside the page

- **Firefox**: pick Deckfall in Firefox's sidebar (View → Sidebar, or the sidebar button), or bind a shortcut
  at `about:addons` → ⚙ → _Manage Extension Shortcuts_.
- **Chrome**: open the side panel (the side panel button in the toolbar) and pick Deckfall from its menu.

## Load it for development

Run `npm install` once, then `npm run build`, which writes `dist/firefox` and `dist/chrome`.
`npm run watch` builds again on every change. The scripts need Node 22.18 or newer, which runs TypeScript
directly.

- **Firefox**: open `about:debugging#/runtime/this-firefox`, click _Load Temporary Add-on…_, and pick
  `dist/firefox/manifest.json`. Click _Reload_ there after each build.
- **Chrome**: open `chrome://extensions`, turn on _Developer mode_, click _Load unpacked_, and pick `dist/chrome`.
  Click the extension's reload button after each build.

## How it fits together

Three parts of the extension run in different places and share one saved state:

```
 Scryfall page              deck view                   background
 (content.ts)               (popup/, popup or panel)    (background.ts)
 + and + SB buttons         lists and edits decks       fetches card details
        │                          │                           │
        └──────────── store.ts: storage.local ─────────────────┘
                      deck state + fetch status
```

- **A click on +** fetches the card's details from Scryfall, then adds it through `store.update`, which reads,
  changes, and saves the state under a lock so the popup, the panel, and Scryfall tabs cannot overwrite each
  other. Every page listens for storage changes and redraws, which is how the deck view and the badges on
  Scryfall stay current.
- **The background script** fills in missing details when the browser starts, and on the deck view's Retry and
  Refresh messages. It runs there so that closing the popup does not cut a fetch short. It records its
  progress as the fetch status, which the deck view's banner shows.

The modules under `src`:

| Module          | What it owns                                                                                                                                                                                                                       |
| --------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `deck.ts`       | The state's types and every change to decks, as plain functions with no storage                                                                                                                                                    |
| `store.ts`      | Loading, saving, and watching the state and the fetch status                                                                                                                                                                       |
| `scryfall.ts`   | Scryfall's API and the URLs of card images and mana symbols                                                                                                                                                                        |
| `decklist.ts`   | Reading and writing deck lists as text                                                                                                                                                                                             |
| `formats.ts`    | The formats a deck can name, and which cards each one does not allow                                                                                                                                                               |
| `prices.ts`     | The stores prices come from, and what a list of cards costs                                                                                                                                                                        |
| `content.ts`    | The buttons on Scryfall's pages                                                                                                                                                                                                    |
| `goldfish.ts`   | The Add to Deckfall button on MTGGoldfish's deck pages                                                                                                                                                                             |
| `background.ts` | The background fetch of card details                                                                                                                                                                                               |
| `popup/`        | The deck view: `main.ts` wires up `decks.ts` (header), `list.ts` (rows, sort, filter), `cards.ts` (categories, order, filter matching, mana curve), `curve.ts`, `preview.ts`, `undo.ts`, `import-export.ts`, and `fetch-status.ts` |

`src/manifest.json` targets Firefox. The build (`build.mjs`) bundles each entry script with esbuild and derives
Chrome's manifest from Firefox's, swapping the background scripts and sidebar for a service worker and Chrome's
side panel, since each browser warns about the other's keys.

## Checks

- `npm test` runs the unit tests for deck changes, deck lists, format legality, categories, sorting, and the filter, with Node's
  test runner on the TypeScript source. They take well under a second.
- `npm run lint` checks the types (`npm run typecheck`), builds, and checks the Firefox build against Firefox's
  rules.
- `npm run test:browser` builds, then drives the extension in real Firefox and Chrome against live Scryfall with
  Selenium: the Scryfall buttons, the deck view, import, and the background fetch. It needs Firefox installed;
  Selenium downloads the drivers and Chrome for Testing on first run. Set `HEADED=1` to watch. A Scryfall outage
  or page change can fail it with no change to Deckfall, so it is separate from `npm test`.

On GitHub, `.github/workflows/ci.yml` runs `npm test` and `npm run lint` on every push and pull request.
`.github/workflows/browser.yml` runs the browser tests nightly and from the Actions tab's _Run workflow_ button.

# Developing Deckfall

## Build and load it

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
  Refresh messages. It also imports MTGGoldfish decks for `goldfish.ts`: imports save the deck as soon as the cards
  are found, then ask for this fetch to add their prices. It runs there so that closing the popup does not cut a fetch short. It records its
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
| `background.ts` | The background fetch of card details, and MTGGoldfish imports                                                                                                                                                                      |
| `popup/`        | The deck view: `main.ts` wires up `decks.ts` (header), `list.ts` (rows, sort, filter), `cards.ts` (categories, order, filter matching, mana curve), `curve.ts`, `preview.ts`, `undo.ts`, `import-export.ts`, and `fetch-status.ts` |

`src/manifest.json` targets Firefox. The build (`build.mjs`) bundles each entry script with esbuild and derives
Chrome's manifest from Firefox's, swapping the background scripts and sidebar for a service worker and Chrome's
side panel, since each browser warns about the other's keys.

## The icon

`icon/icon.svg` is the icon's source. Chrome takes no SVG icons, so `npm run icons` renders it into
`icon/icon-<size>.png` at 16, 32, 48, 96, and 128 pixels, and the build copies those into both extensions. Run it
after changing the SVG and commit the PNGs; `npm run lint` fails while they are out of date.

## Checks

- `npm test` runs the unit tests for deck changes, deck lists, format legality, categories, sorting, and the filter, with Node's
  test runner on the TypeScript source. They take well under a second.
- `npm run lint` checks the types (`npm run typecheck`), that the icon PNGs match `icon/icon.svg`, builds, and
  checks the Firefox build against Firefox's rules.
- `npm run test:browser` builds, then drives the extension in real Firefox and Chrome against live Scryfall with
  Selenium: the Scryfall buttons, the deck view, import, and the background fetch. It needs Firefox installed;
  Selenium downloads the drivers and Chrome for Testing on first run. Set `HEADED=1` to watch. A Scryfall outage
  or page change can fail it with no change to Deckfall, so it is separate from `npm test`.

On GitHub, `.github/workflows/ci.yml` runs `npm test` and `npm run lint` on every push and pull request.
`.github/workflows/browser.yml` runs the browser tests nightly and from the Actions tab's _Run workflow_ button.

## Release it

Bump `version` in `src/manifest.json`, commit, and push a tag naming that version, such as `v1.2.0`. The release
workflow (`.github/workflows/release.yml`) then checks that the tag matches the manifest's version, runs the checks,
and attaches three zips to a GitHub release:

- `deckfall-firefox-<version>.zip` to upload to Firefox Add-ons.
- `deckfall-chrome-<version>.zip` to upload to the Chrome Web Store.
- `deckfall-source-<version>.zip`, the tagged source. Firefox Add-ons asks for it because esbuild bundles the
  scripts; its reviewers rebuild the extension with `npm ci` and `npm run build`, which need Node 22.18 or newer.

When the repository has the secrets `AMO_JWT_ISSUER` and `AMO_JWT_SECRET`, an API key from
[Firefox Add-ons](https://addons.mozilla.org/developers/addon/api/key/), the workflow also submits the version and its
source for review, with the listing in `docs/store/amo-metadata.json`. Mozilla emails the result. Without the
secrets, upload the zips by hand.

`npm run package` builds the same zips locally into `web-ext-artifacts`. It refuses to run with uncommitted changes,
since the source zip holds the last commit.

Store screenshots are in `docs/store`: 2560×1600 for Firefox Add-ons, and the 1280×800 copies in `docs/store/chrome`
that the Chrome Web Store requires.

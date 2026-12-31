# Deckfall

Build Magic: The Gathering decks while you search [Scryfall](https://scryfall.com). Deckfall puts a **+** button on
every card, and keeps your decks in a panel beside the page.

![Deckfall beside a Scryfall search](docs/store/1-search.jpg)

## What it does

- **Add cards with one click.** **+** adds a card to the active deck and **+ SB** to its sideboard. Each button shows
  which deck it adds to and how many copies the deck already holds.
- **Keep the deck beside the page.** The deck view opens as a toolbar popup or in Firefox's sidebar or Chrome's side
  panel. It lists the deck by type with mana costs, sorts by name or mana cost, filters by name or type, previews
  card images, and draws the mana curve.
- **Check legality.** Pick a format and Deckfall marks banned cards, cards the format never allowed, and cards over
  the copy limit in red. Commander decks count their Game Changers for the brackets.
- **Import and export lists** from Arena, MTGO, Moxfield, Archidekt, and most other sites, or add a deck from an
  MTGGoldfish deck page with one click.
- **Plan your purchases.** Estimate a deck's cost at TCGplayer, Cardmarket, or Cardhoarder, mark the cards you own,
  and copy the list of cards still to buy.
- **Undo removals** with the Undo bar, Ctrl+Z, Cmd+Z, or U, even for a deleted deck.

<p>
  <img src="docs/images/deck-view.png" alt="The deck view" width="300" />
  <img src="docs/images/purchase-list.png" alt="The purchase list" width="300" />
</p>

The [user manual](docs/manual.md) explains every feature.

## Install

Deckfall works in Firefox 142 or newer and in Chromium browsers (Chrome, Edge, Brave). It is not in the add-on stores
yet. Until then, build it and load it from source as [docs/development.md](docs/development.md#build-and-load-it)
describes.

## Build from source

These steps build an exact copy of the extension that is published on Firefox Add-ons.

**Requirements**

- Any operating system Node.js supports: Linux, macOS, or Windows. Releases are built on Ubuntu, and the steps are
  tested on macOS 27.
- Node.js 22.18 or newer, with the npm it ships. Releases use Node.js 24; tested with Node.js 24.6.0 and npm
  11.5.1.
- Internet access for `npm ci`, which downloads the exact dependency versions in `package-lock.json`.

**Install Node.js and npm**

Download the LTS installer from [nodejs.org](https://nodejs.org/en/download), which includes npm, or use a version
manager such as `nvm install 24`. Check with `node --version` and `npm --version`.

**Build**

1. Unpack the source and open a terminal in its folder, the one holding `package.json`.
2. Run `npm ci` to install the dependencies.
3. Run `npm run build`. It runs `build.mjs`, which bundles the TypeScript in `src` with esbuild and copies the HTML,
   CSS, icons, and manifest.

The Firefox extension is then in `dist/firefox`, with the same files as the published package; `dist/chrome` holds
the Chrome version. `npm run package` zips both, along with the source.

## Privacy

Decks are saved only in your browser. Deckfall talks to no server except Scryfall's public API, for card details and
prices, and it collects no data. It runs only on `scryfall.com` and `www.mtggoldfish.com`.

Deckfall is not made by or affiliated with Scryfall, MTGGoldfish, or Wizards of the Coast. Card data and images come
from Scryfall.

## Development

[docs/development.md](docs/development.md) covers building, loading the extension for development, how the code fits
together, the tests, and packaging for the stores.

## License

Deckfall is released under the [MIT License](LICENSE).

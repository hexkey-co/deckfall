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

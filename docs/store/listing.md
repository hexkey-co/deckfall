# Store listing

The text for each store's listing. Releases attach the zips to upload, and the screenshots are in this folder
(`chrome/` for the Chrome Web Store).

## Shared

**Name:** Deckfall

**Summary** (Firefox allows 250 characters, Chrome 132):

> Build Magic: The Gathering decks while you search Scryfall. Add cards with one click and keep your deck beside the
> page.

**Description:**

> Deckfall puts a + button on every card on Scryfall. Click it and the card goes into your deck, which stays open in
> the sidebar while you keep searching.
>
> - Add cards to the main deck or the sideboard with one click, from search results or card pages.
> - Keep as many decks as you like, listed by type with mana costs, sorted by name or mana cost, with card previews
>   and a mana curve.
> - Pick a format and see which cards it bans or does not allow, and which cards go over the copy limit. Commander
>   decks count their Game Changers.
> - Import and export lists from Arena, MTGO, Moxfield, Archidekt and most other sites, or add an MTGGoldfish deck
>   with one click.
> - Estimate a deck's cost at TCGplayer, Cardmarket or Cardhoarder, mark the cards you own, and copy the list of
>   cards you still need.
> - Undo any removal, even a deleted deck.
>
> Your decks are saved only in your browser. Deckfall collects no data and talks only to Scryfall's public API.
>
> Deckfall is not made by or affiliated with Scryfall, MTGGoldfish or Wizards of the Coast. Card data and images
> come from Scryfall.

**License:** MIT

**Support site:** https://github.com/hexkey-co/deckfall/issues

## Firefox Add-ons

The release workflow submits the listing in `amo-metadata.json`: this summary and description, the categories Games
& Entertainment and Shopping, the MIT license, the support site, and these notes for Mozilla's reviewer. Change
both files together. Mozilla takes the metadata from a version's submission only when the add-on is new; later edits
go through the listing page.

No privacy policy is needed; the manifest declares that Deckfall collects no data.

**Notes to the reviewer:**

> The scripts are bundled with esbuild from the TypeScript in `src`. The attached source's README, under "Build from
> source", gives the requirements and steps: on any OS with Node.js 22.18 or newer (releases use Node.js 24), run
> `npm ci` and then `npm run build`. The result in `dist/firefox` matches the uploaded package file for file.
>
> Deckfall's content scripts run on scryfall.com, to add its buttons to card images, and on www.mtggoldfish.com, to
> add an import button to deck pages. Card details and prices come from Scryfall's public API (api.scryfall.com).
> No remote code is loaded and no data is sent anywhere else.

## Chrome Web Store

**Category:** Entertainment

**Single purpose:** Build Magic: The Gathering decks from cards found on Scryfall.

**Permission justifications:**

- `storage`: saves the user's decks and settings in the browser.
- `sidePanel`: shows the deck in Chrome's side panel beside the page.
- Host access to `scryfall.com`: adds the + buttons to card images on Scryfall.
- Host access to `www.mtggoldfish.com`: adds the Add to Deckfall button to MTGGoldfish deck pages.

**Remote code:** No.

**Data usage:** collects no user data.

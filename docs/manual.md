# Deckfall user manual

Deckfall lets you build Magic: The Gathering decks while you search [Scryfall](https://scryfall.com). Click **+** on a
card and it goes into your deck. The deck lives in your browser, in a popup or a panel beside the page.

- [Adding cards from Scryfall](#adding-cards-from-scryfall)
- [The deck view](#the-deck-view)
- [Managing decks](#managing-decks)
- [Editing the list](#editing-the-list)
- [Formats and legality](#formats-and-legality)
- [Import, Extend, and Export](#import-extend-and-export)
- [Importing from MTGGoldfish](#importing-from-mtggoldfish)
- [Undo](#undo)
- [Cost and the purchase list](#cost-and-the-purchase-list)
- [Card details and Refresh](#card-details-and-refresh)
- [Your data](#your-data)
- [Troubleshooting](#troubleshooting)

## Adding cards from Scryfall

Every card image on Scryfall gets two buttons in its top right corner, in search results and on card pages:

- **+** adds one copy to the active deck. Hovering it shows the deck's name, so you always know where the card goes.
- **+ SB** adds one copy to the active deck's sideboard.

Once a deck holds a card, its button shows how many copies, such as **+ 2**. The buttons show up when you hover the
card, and stay visible on cards already in the deck.

![Deckfall's buttons on Scryfall, with the deck view in the sidebar](store/1-search.jpg)

The card shows up in the deck view right away. Its details, such as mana cost and legality, arrive a moment later.

## The deck view

Click the Deckfall button in the browser's toolbar to open the deck view as a popup. To keep it open beside the page
while you search, open it as a panel instead:

- **Firefox**: open the sidebar (View → Sidebar, or the sidebar button) and pick Deckfall. To set a keyboard
  shortcut, go to `about:addons` → ⚙ → _Manage Extension Shortcuts_.
- **Chrome, Edge, Brave**: open the side panel from the toolbar and pick Deckfall from its menu.

![The deck view showing a Pauper Elves deck](images/deck-view.png)

The list groups cards by type (creatures, artifacts, enchantments, planeswalkers, instants, sorceries, lands), with
the sideboard last. Each heading shows how many cards it holds, and each row shows the card's quantity, name, and mana
cost.

- **Sort by** name or mana cost, and the arrow button flips the order.
- **Filter** narrows the list to cards whose name or type contains what you type, such as `elf` or `instant`.
- **Resting on a card's name** for half a second shows the card's image. Clicking the name opens its Scryfall page.
- **The mana curve** under the list counts the main deck's spells at each mana value, from 0 to 7+, with their
  average. Lands are left out.

![The mana curve](images/mana-curve.png)

## Managing decks

You can keep as many decks as you like. The header controls them:

- The **deck menu** switches the active deck, which is where Scryfall's buttons add cards.
- **+ New** asks for a name, creates the deck, and switches to it.
- **Rename** changes the active deck's name.
- **Delete** deletes the active deck at once. To get it back, see [Undo](#undo).

## Editing the list

Each row has buttons for that card:

| Button | What it does                                                         |
| ------ | -------------------------------------------------------------------- |
| **↓**  | Moves one copy to the sideboard (**↑** on sideboard rows moves back) |
| **+**  | Adds a copy                                                          |
| **−**  | Removes a copy, and the card when it was the last one                |
| **×**  | Removes the card with all its copies                                 |

Different printings of a card count as one card, so adding Lightning Bolt from two sets gives one row with two
copies.

## Formats and legality

Pick the deck's format from **Format**: Standard, Pioneer, Modern, Legacy, Vintage, Pauper, Commander, and every other
format Scryfall tracks. Leave it empty for no checks.

![A Commander deck with two cards it does not allow](images/legality.png)

Deckfall then marks every card the format does not allow with a red row, and the reason shows when you hover the
row. The number of such cards shows beside the format. A card is not allowed when:

- the format bans it, or it was never legal there;
- the deck holds more copies than the format allows. That is four in most formats, counting the sideboard, one for
  restricted cards in Vintage, and one in Commander and other singleton formats.

Basic lands have no limit, and cards whose text allows any number, such as Relentless Rats or Seven Dwarves, follow
their own text.

Commander and other singleton formats have no sideboard, so there the sideboard works as a "maybe" pile for cards you
are still considering. Only bans are flagged there.

**Commander brackets.** Commander decks badge the format's Game Changers with **GC** and count them beside the
format. The brackets limit them: none in brackets 1 and 2, up to three in bracket 3, up to six in bracket 4, and any
number in bracket 5.

## Import, Extend, and Export

- **Import** creates a new deck from a list you paste. Give it a name, or leave the name empty for "Imported deck".
- **Extend** adds the cards of a pasted list to the active deck instead.
- **Export** copies the active deck to the clipboard as a list, main deck first, then the sideboard.

![Pasting a list to import](images/import.png)

Lists can come from Arena, MTGO, Moxfield, Archidekt, or most other sites: one card per line, such as
`4 Lightning Bolt`, `4x Lightning Bolt`, or `+4 Lightning Bolt`. Set codes and collector numbers after the name are
ignored. A line reading `Sideboard` starts the sideboard, and so does `SB:` before a card. A list with neither, as MTGO
writes, starts its sideboard after the first blank line. Cards under `Maybeboard` are skipped. Deckfall says which
names Scryfall could not find, and imports the rest.

The deck appears within a second or two. Prices fill in shortly after.

## Importing from MTGGoldfish

On an MTGGoldfish deck page, **Add to Deckfall** sits beside the Download button. One click imports the deck as a new
deck, with its name and format, and makes it the active deck. Commander decks keep their commander in the main deck.

In Firefox you may need to allow Deckfall on MTGGoldfish first. See [Troubleshooting](#troubleshooting).

## Undo

Removing a card, with **×** or by removing its last copy, shows an **Undo** bar for six seconds. The bar waits while
your pointer rests on it.

![The Undo bar after removing Sol Ring](images/undo.png)

Deleting a deck shows the same bar. The keyboard undoes too, also after the bar is gone:

- **Ctrl+Z** (Windows, Linux), **Cmd+Z** (Mac), or **U**. Each press undoes the latest removal from the active deck
  or the last deck you deleted, whichever came last. Pressing again goes further back, through the last 50 removals
  since the deck view opened.
- The keys do nothing while you are typing in a text field.

The last deleted deck stays saved for a day, so you can bring it back even after closing the popup.

## Cost and the purchase list

Prices stay hidden until you ask for them.

**$** shows the deck's estimated cost and each row's price, at TCGplayer (US dollars), Cardmarket (euros), or
Cardhoarder (MTGO tickets). Pick the store beside the total. Prices are Scryfall's daily prices for each card's
cheapest printing, so they are an estimate: the cheapest printing is often a promo or an old edition, and the
printing you want may cost much more. Hover **(est.)** to see where the values come from.

**🛒** turns on the purchase list, for tracking which cards you already own:

- Each row gets a ring. A **click** marks one more copy as owned, and **holding** it marks every copy. Clicking a
  full ring clears it.
- Rows price only the copies you still need, and a bar shows how many copies are left to buy and their cost.
- **Hide owned** hides the cards you have every copy of.
- **Copy list** copies the cards you still need as a list, ready to paste into a store's mass entry.

![The purchase list with some cards owned](images/purchase-list.png)

Owned copies are saved per deck.

## Card details and Refresh

Deckfall gets every card's details from Scryfall: mana cost, type, legality, Game Changer status, and prices. If
Scryfall was unreachable when you added a card, Deckfall tries again the next time the browser starts. A banner at the
top of the deck view shows the progress, and **Retry** appears there when a fetch fails.

**Refresh** fetches the details of every card in the active deck again, such as after a ban list update or to get
today's prices.

## Your data

- Decks are saved in your browser's extension storage, on this computer only. They are not synced between browsers
  or devices. Use Export to keep a copy or move a deck.
- Deckfall sends no data anywhere except card lookups to Scryfall's public API. It has no account, analytics, or
  tracking.
- Uninstalling Deckfall deletes its saved decks. Export the ones you want to keep first.

## Troubleshooting

**No buttons on Scryfall or MTGGoldfish.** Reload the page after installing or updating Deckfall. In Firefox, check
that Deckfall may access the site: open `about:addons` → Deckfall → _Permissions_, and turn on access for
`scryfall.com` and `www.mtggoldfish.com`. You can also allow it from the Extensions button (the puzzle piece) in the
toolbar while the site is open.

**A card has no mana cost or category.** Its details did not arrive yet. Wait for the banner, or click **Retry** or
**Refresh**.

**Adding cards feels slow after many clicks.** Scryfall allows only a few requests per second, so Deckfall spaces its
requests out. Each card still gets added; its details may take a moment.

**A price looks too low.** Prices come from each card's cheapest printing. See
[Cost and the purchase list](#cost-and-the-purchase-list).

// The active deck's cards: the summary line, the sort and filter controls,
// and one row per card, grouped by category with the sideboard last.

import {
  activeDeck,
  allCards,
  type Board,
  changeQuantity,
  count,
  type Deck,
  type Entry,
  moveCard,
  type Removal,
  removeCard,
  type State,
} from "../deck.ts";
import { describeIllegality, isGameChanger } from "../formats.ts";
import { cost, formatPrice, PRICE_SOURCES, type PriceSource, priceOf } from "../prices.ts";
import { symbolUrl } from "../scryfall.ts";
import * as store from "../store.ts";
import { cardCount, CATEGORIES, category, compareBy, matchesFilter, type SortField } from "./cards.ts";
import { byId } from "./dom.ts";
import { attachPreview, hidePreview } from "./preview.ts";
import { offerUndo } from "./undo.ts";

const toolbar = byId("toolbar");
const summary = byId("summary");
const cardList = byId<HTMLUListElement>("cards");
const empty = byId("empty");
const sort = byId<HTMLSelectElement>("sort");
const sortDirection = byId<HTMLButtonElement>("sort-direction");
const filter = byId<HTMLInputElement>("filter");
const noMatches = byId("no-matches");
const costRow = byId("cost-row");
const costText = byId("cost");
const priceSource = byId<HTMLSelectElement>("price-source");

// The last state rendered, to render again when the sort or filter changes.
let current: State | null = null;

// The sort order is a view preference, kept per browser rather than per deck.
sort.value = localStorage.getItem("deckfall.sort") ?? "name";
const sortField = () => sort.value as SortField;
let descending = localStorage.getItem("deckfall.sortDirection") === "desc";

function renderSortDirection() {
  sortDirection.textContent = descending ? "↓" : "↑";
  sortDirection.title = descending ? "Descending; click for ascending" : "Ascending; click for descending";
  sortDirection.setAttribute("aria-label", descending ? "Sort descending" : "Sort ascending");
}
renderSortDirection();

// The store prices come from is a view preference too.
priceSource.append(...Object.entries(PRICE_SOURCES).map(([key, { store, unit }]) => new Option(`${store} (${unit})`, key)));
priceSource.value = localStorage.getItem("deckfall.priceSource") ?? "usd";
const source = () => priceSource.value as PriceSource;

// Prices stay out of the way until the $ button asks for them.
const showCostButton = byId<HTMLButtonElement>("show-cost");
let showCost = localStorage.getItem("deckfall.showCost") === "true";
function renderShowCost() {
  showCostButton.setAttribute("aria-pressed", String(showCost));
  showCostButton.title = showCost ? "Hide the deck's cost" : "Show the deck's cost";
  document.body.classList.toggle("show-cost", showCost);
}
renderShowCost();

export function renderList(state: State) {
  current = state;
  const deck = activeDeck(state);
  // Redrawing replaces the hovered row without a mouseleave.
  hidePreview();

  // Without a deck there is nothing to sort, and the summary is a sentence.
  toolbar.classList.toggle("no-deck", !deck);
  if (!deck) {
    summary.textContent = "No decks yet. Create one, or add a card and a deck is made for you.";
    cardList.replaceChildren();
    empty.hidden = filter.hidden = noMatches.hidden = true;
    return;
  }

  const hasCards = allCards(deck).length > 0;
  // The total counts the main deck only, as deck sizes are usually given.
  summary.textContent =
    cardCount(count(deck.cards)) + (deck.sideboard?.length ? ` · ${count(deck.sideboard)} in sideboard` : "");
  empty.hidden = hasCards;
  filter.hidden = !hasCards;
  costRow.hidden = !hasCards || !showCost;
  if (showCost) renderCost(deck);

  // The filter narrows the list; the summary above keeps the deck's totals,
  // and each heading counts the cards it shows.
  const cards = deck.cards.filter((c) => matchesFilter(c, filter.value));
  const sideboard = (deck.sideboard ?? []).filter((c) => matchesFilter(c, filter.value));
  noMatches.hidden = !hasCards || cards.length + sideboard.length > 0;
  // Quantities are as wide as the deck's widest, so "1×" needs no room for "10×".
  const digits = Math.max(1, ...allCards(deck).map((c) => String(c.quantity).length));
  cardList.style.setProperty("--quantity-digits", String(digits));

  // Sorting before grouping keeps the chosen order within each category.
  const compare = compareBy(sortField(), descending);
  const groups = Map.groupBy(cards.toSorted(compare), category);
  cardList.replaceChildren(
    ...CATEGORIES.flatMap((name) => {
      const group = groups.get(name);
      return group ? [categoryHeading(name, group), ...group.map((card) => cardRow(deck, card, "cards"))] : [];
    }),
    ...(sideboard.length
      ? [
          categoryHeading("Sideboard", sideboard, "sideboard"),
          ...sideboard.toSorted(compare).map((card) => cardRow(deck, card, "sideboard")),
        ]
      : []),
  );
  cardList.classList.toggle("scrolls", cardList.scrollHeight > cardList.clientHeight);
}

// The deck's estimated cost at the chosen store: the main deck, then the
// sideboard, and how many cards have no price there.
function renderCost(deck: Deck) {
  const main = cost(deck.cards, source());
  const side = cost(deck.sideboard ?? [], source());
  const unpriced = main.unpriced + side.unpriced;
  costText.replaceChildren(
    `≈ ${formatPrice(main.total, source())}`,
    ...(deck.sideboard?.length ? [` · SB ${formatPrice(side.total, source())}`] : []),
  );
  if (unpriced) {
    const note = document.createElement("span");
    note.className = "unpriced";
    note.textContent = ` · ${unpriced} unpriced`;
    costText.append(note);
  }
  costText.title =
    `The cheapest printing of each card at ${PRICE_SOURCES[source()].store}, from Scryfall's daily prices, for the ` +
    `main deck${deck.sideboard?.length ? " and, after SB, the sideboard" : ""}.` +
    (unpriced ? ` ${cardCount(unpriced)} without a price there are left out.` : "") +
    " Refresh fetches the prices again.";
}

// Empties the filter, as when switching to another deck.
export function clearFilter() {
  filter.value = "";
}

function categoryHeading(name: string, cards: Entry[], extraClass = "") {
  const heading = document.createElement("li");
  heading.className = `category ${extraClass}`.trim();
  const quantity = document.createElement("span");
  quantity.textContent = String(count(cards));
  heading.append(name, quantity);
  return heading;
}

// Renders "{2}{W/U} // {R}" as Scryfall's symbol images, keeping " // ".
function manaCost(cost: string) {
  const span = document.createElement("span");
  span.className = "mana";
  for (const part of cost.split(/(\{[^}]+\}| \/\/ )/).filter(Boolean)) {
    if (!part.startsWith("{")) {
      const separator = document.createElement("span");
      separator.className = "separator";
      separator.textContent = part.trim();
      span.append(separator);
      continue;
    }
    const symbol = document.createElement("img");
    symbol.src = symbolUrl(part);
    symbol.alt = part;
    span.append(symbol);
  }
  return span;
}

// What a row's copies cost at the chosen store, with one copy's price on hover.
function rowPrice(card: Entry) {
  const span = document.createElement("span");
  span.className = "price";
  const price = priceOf(card, source());
  if (price === null) {
    span.textContent = "–";
    span.title = card.prices ? `No ${PRICE_SOURCES[source()].store} price` : "Price not fetched yet";
  } else {
    span.textContent = formatPrice(price * card.quantity, source());
    span.title = `${formatPrice(price, source())} each, cheapest printing`;
  }
  return span;
}

function rowButton(text: string, title: string, onClick: () => void, className = "") {
  const button = document.createElement("button");
  button.type = "button";
  button.className = className;
  button.textContent = text;
  button.title = title;
  button.addEventListener("click", onClick);
  return button;
}

// A row for a card on a board: "cards" for the main deck, or "sideboard".
function cardRow(deck: Deck, card: Entry, board: Board) {
  const item = document.createElement("li");
  // Cards the deck's format does not allow are marked, with the reason.
  const reason = describeIllegality(deck, card);
  if (reason) {
    item.classList.add("illegal");
    item.title = reason;
  }

  const quantity = document.createElement("span");
  quantity.className = "quantity";
  quantity.textContent = `${card.quantity}×`;

  // The name fills the row's free space; only its text links to the card on
  // Scryfall and shows the preview.
  const name = document.createElement("span");
  name.className = "name";
  let text: HTMLElement;
  if (card.uri) {
    const link = document.createElement("a");
    link.href = card.uri;
    link.target = "_blank";
    text = link;
  } else {
    text = document.createElement("span");
  }
  text.textContent = card.name;
  name.append(text);
  attachPreview(item, text, card);
  // Beside the name rather than in it, so a long name cannot hide it.
  const badges: HTMLElement[] = [];
  if (isGameChanger(deck, card)) {
    const badge = document.createElement("span");
    badge.className = "game-changer";
    badge.textContent = "GC";
    badge.title = "Game Changer: Commander brackets 1 and 2 allow none, bracket 3 up to three, bracket 4 up to six";
    badges.push(badge);
  }

  const change = (apply: (state: State) => void) => () => store.update(apply);
  // Removing a card offers to undo it.
  const remove = (apply: (state: State) => Removal | null) => async () => {
    const removal = await store.update(apply);
    if (removal) offerUndo(removal);
  };
  item.append(
    quantity,
    name,
    ...badges,
    manaCost(card.manaCost ?? ""),
    ...(showCost ? [rowPrice(card)] : []),
    board === "sideboard"
      ? rowButton("↑", "Move one copy to the main deck", change((s) => moveCard(s, deck.id, card.name, "sideboard", "cards")))
      : rowButton("↓", "Move one copy to the sideboard", change((s) => moveCard(s, deck.id, card.name, "cards", "sideboard"))),
    rowButton("+", "Add one copy", change((s) => changeQuantity(s, deck.id, card.name, 1, board))),
    rowButton("−", "Remove one copy", remove((s) => changeQuantity(s, deck.id, card.name, -1, board))),
    rowButton(
      "×",
      `Remove from ${board === "sideboard" ? "sideboard" : "deck"}`,
      remove((s) => removeCard(s, deck.id, card.name, board)),
      "danger",
    ),
  );
  return item;
}

// Sort and filter changes before the first render have nothing to redraw.
const renderAgain = () => current && renderList(current);

filter.addEventListener("input", renderAgain);
filter.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && filter.value) {
    event.preventDefault(); // Clear the filter, not close the popup.
    clearFilter();
    renderAgain();
  }
});

sort.addEventListener("change", () => {
  localStorage.setItem("deckfall.sort", sort.value);
  renderAgain();
});

showCostButton.addEventListener("click", () => {
  showCost = !showCost;
  localStorage.setItem("deckfall.showCost", String(showCost));
  renderShowCost();
  renderAgain();
});

priceSource.addEventListener("change", () => {
  localStorage.setItem("deckfall.priceSource", priceSource.value);
  renderAgain();
});

sortDirection.addEventListener("click", () => {
  descending = !descending;
  localStorage.setItem("deckfall.sortDirection", descending ? "desc" : "asc");
  renderSortDirection();
  renderAgain();
});

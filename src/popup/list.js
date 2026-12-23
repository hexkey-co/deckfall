// The active deck's cards: the summary line, the sort and filter controls,
// and one row per card, grouped by category with the sideboard last.

import { activeDeck, allCards, changeQuantity, count, moveCard, removeCard } from "../deck.js";
import { symbolUrl } from "../scryfall.js";
import * as store from "../store.js";
import { cardCount, CATEGORIES, category, compareBy, matchesFilter } from "./cards.js";
import { attachPreview, hidePreview } from "./preview.js";

const toolbar = document.getElementById("toolbar");
const summary = document.getElementById("summary");
const cardList = document.getElementById("cards");
const empty = document.getElementById("empty");
const sort = document.getElementById("sort");
const sortDirection = document.getElementById("sort-direction");
const filter = document.getElementById("filter");
const noMatches = document.getElementById("no-matches");

// The last state rendered, to render again when the sort or filter changes.
let current = null;

// The sort order is a view preference, kept per browser rather than per deck.
sort.value = localStorage.getItem("deckfall.sort") ?? "name";
let descending = localStorage.getItem("deckfall.sortDirection") === "desc";

function renderSortDirection() {
  sortDirection.textContent = descending ? "↓" : "↑";
  sortDirection.title = descending ? "Descending; click for ascending" : "Ascending; click for descending";
  sortDirection.setAttribute("aria-label", descending ? "Sort descending" : "Sort ascending");
}
renderSortDirection();

export function renderList(state) {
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

  // The filter narrows the list; the summary above keeps the deck's totals,
  // and each heading counts the cards it shows.
  const cards = deck.cards.filter((c) => matchesFilter(c, filter.value));
  const sideboard = (deck.sideboard ?? []).filter((c) => matchesFilter(c, filter.value));
  noMatches.hidden = !hasCards || cards.length + sideboard.length > 0;

  // Sorting before grouping keeps the chosen order within each category.
  const compare = compareBy(sort.value, descending);
  const groups = Map.groupBy(cards.toSorted(compare), category);
  cardList.replaceChildren(
    ...CATEGORIES.filter((name) => groups.has(name)).flatMap((name) => [
      categoryHeading(name, groups.get(name)),
      ...groups.get(name).map((card) => cardRow(deck, card, "cards")),
    ]),
    ...(sideboard.length
      ? [
          categoryHeading("Sideboard", sideboard, "sideboard"),
          ...sideboard.toSorted(compare).map((card) => cardRow(deck, card, "sideboard")),
        ]
      : []),
  );
}

// Empties the filter, as when switching to another deck.
export function clearFilter() {
  filter.value = "";
}

function categoryHeading(name, cards, extraClass = "") {
  const heading = document.createElement("li");
  heading.className = `category ${extraClass}`.trim();
  const quantity = document.createElement("span");
  quantity.textContent = count(cards);
  heading.append(name, quantity);
  return heading;
}

// Renders "{2}{W/U} // {R}" as Scryfall's symbol images, keeping " // ".
function manaCost(cost) {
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

function rowButton(text, title, onClick, className = "") {
  const button = document.createElement("button");
  button.type = "button";
  button.className = className;
  button.textContent = text;
  button.title = title;
  button.addEventListener("click", onClick);
  return button;
}

// A row for a card on a board: "cards" for the main deck, or "sideboard".
function cardRow(deck, card, board) {
  const item = document.createElement("li");

  const quantity = document.createElement("span");
  quantity.className = "quantity";
  quantity.textContent = `${card.quantity}×`;

  // The name fills the row's free space; only its text links to the card on
  // Scryfall and shows the preview.
  const name = document.createElement("span");
  name.className = "name";
  const text = document.createElement(card.uri ? "a" : "span");
  text.textContent = card.name;
  if (card.uri) {
    text.href = card.uri;
    text.target = "_blank";
  }
  name.append(text);
  attachPreview(item, text, card);

  const change = (apply) => () => store.update(apply);
  item.append(
    quantity,
    name,
    manaCost(card.manaCost ?? ""),
    board === "sideboard"
      ? rowButton("↑", "Move one copy to the main deck", change((s) => moveCard(s, deck.id, card.name, "sideboard", "cards")))
      : rowButton("↓", "Move one copy to the sideboard", change((s) => moveCard(s, deck.id, card.name, "cards", "sideboard"))),
    rowButton("+", "Add one copy", change((s) => changeQuantity(s, deck.id, card.name, 1, board))),
    rowButton("−", "Remove one copy", change((s) => changeQuantity(s, deck.id, card.name, -1, board))),
    rowButton(
      "×",
      `Remove from ${board === "sideboard" ? "sideboard" : "deck"}`,
      change((s) => removeCard(s, deck.id, card.name, board)),
      "danger",
    ),
  );
  return item;
}

filter.addEventListener("input", () => renderList(current));
filter.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && filter.value) {
    event.preventDefault(); // Clear the filter, not close the popup.
    clearFilter();
    renderList(current);
  }
});

sort.addEventListener("change", () => {
  localStorage.setItem("deckfall.sort", sort.value);
  renderList(current);
});

sortDirection.addEventListener("click", () => {
  descending = !descending;
  localStorage.setItem("deckfall.sortDirection", descending ? "desc" : "asc");
  renderSortDirection();
  renderList(current);
});

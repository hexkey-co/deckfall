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
  ownedCopies,
  type Removal,
  removeCard,
  setOwned,
  type State,
} from "../deck.ts";
import { formatToBuyList } from "../decklist.ts";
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
// Purchase mode shows prices too, whatever the $ button says.
const pricesShown = () => showCost || buyMode;
function renderShowCost() {
  showCostButton.setAttribute("aria-pressed", String(pricesShown()));
  showCostButton.disabled = buyMode;
  showCostButton.title = buyMode
    ? "The purchase list always shows prices"
    : showCost
      ? "Hide the deck's cost"
      : "Show the deck's cost";
  document.body.classList.toggle("show-cost", pricesShown());
}

// Purchase mode adds a ring to each row for marking the copies the player
// has, and a bar with what is left to buy.
const buyModeButton = byId<HTMLButtonElement>("buy-mode");
const buyRow = byId("buy-row");
const toBuyText = byId("to-buy");
const hideOwned = byId<HTMLInputElement>("hide-owned");
const copyToBuy = byId<HTMLButtonElement>("copy-to-buy");
let buyMode = localStorage.getItem("deckfall.buyMode") === "true";
hideOwned.checked = localStorage.getItem("deckfall.hideOwned") === "true";
function renderBuyMode() {
  buyModeButton.setAttribute("aria-pressed", String(buyMode));
  buyModeButton.title = buyMode ? "Leave the purchase list" : "Purchase list: mark the cards you have";
  document.body.classList.toggle("buy-mode", buyMode);
}
renderBuyMode();
renderShowCost();

const toBuy = (entries: Entry[]) =>
  entries.map((e) => ({ ...e, quantity: e.quantity - ownedCopies(e) })).filter((e) => e.quantity > 0);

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
  costRow.hidden = !hasCards || !pricesShown();
  if (pricesShown()) renderCost(deck);
  buyRow.hidden = !hasCards || !buyMode;
  if (buyMode) renderToBuy(deck);

  // The filter narrows the list; the summary above keeps the deck's totals,
  // and each heading counts the cards it shows.
  const shown = (c: Entry) =>
    matchesFilter(c, filter.value) && !(buyMode && hideOwned.checked && ownedCopies(c) === c.quantity);
  const cards = deck.cards.filter(shown);
  const sideboard = (deck.sideboard ?? []).filter(shown);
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
    formatPrice(main.total, source()),
    ...(deck.sideboard?.length ? [` · SB ${formatPrice(side.total, source())}`] : []),
  );
  const estimate = document.createElement("span");
  estimate.className = "estimate";
  estimate.textContent = " (est.)";
  estimate.title = "Values taken from Scryfall";
  costText.append(estimate);
  if (unpriced) {
    const note = document.createElement("span");
    note.className = "unpriced";
    note.textContent = ` · ${unpriced} unpriced`;
    note.title = `${cardCount(unpriced)} without a ${PRICE_SOURCES[source()].store} price, left out of the total`;
    costText.append(note);
  }
}

// How many copies are left to buy across both boards, with their estimated
// cost when prices are shown.
function renderToBuy(deck: Deck) {
  const needed = toBuy(allCards(deck));
  const copies = count(needed);
  toBuyText.textContent = copies ? `${copies} to buy` : "You have every card";
  toBuyText.classList.toggle("done", copies === 0);
  copyToBuy.disabled = copies === 0;
  if (copies) {
    const estimate = document.createElement("span");
    estimate.className = "estimate";
    estimate.textContent = " (est.)";
    estimate.title = "Values taken from Scryfall";
    toBuyText.append(` · ${formatPrice(cost(needed, source()).total, source())}`, estimate);
  }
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
  // The purchase list prices only the copies still to buy.
  const copies = buyMode ? card.quantity - ownedCopies(card) : card.quantity;
  if (copies === 0) return span;
  if (price === null) {
    span.textContent = "–";
    span.title = card.prices ? `No ${PRICE_SOURCES[source()].store} price` : "Price not fetched yet";
  } else {
    span.textContent = formatPrice(price * copies, source());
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

// A long press marks every copy owned; a click marks one more, back to none
// after all. A press that has passed the long-press mark skips its click.
const LONG_PRESS = 500; // milliseconds
let pressTimer: ReturnType<typeof setTimeout> | undefined;
let longPressed = false;

function ownedRing(deck: Deck, card: Entry, board: Board) {
  const owned = ownedCopies(card);
  const all = owned === card.quantity;
  const ring = rowButton(
    all ? "✓" : owned ? `${owned}/${card.quantity}` : "",
    `${owned} of ${card.quantity} owned. Click to mark one more; hold to mark all.`,
    () => {
      if (longPressed) return void (longPressed = false);
      store.update((s) => setOwned(s, deck.id, card.name, board, all ? 0 : owned + 1));
    },
    `owned-ring${all ? " all" : owned ? " some" : ""}`,
  );
  ring.setAttribute("aria-label", `${owned} of ${card.quantity} owned`);
  const cancel = () => clearTimeout(pressTimer);
  ring.addEventListener("pointerdown", () => {
    longPressed = false;
    cancel();
    pressTimer = setTimeout(() => {
      longPressed = true;
      store.update((s) => setOwned(s, deck.id, card.name, board, card.quantity));
    }, LONG_PRESS);
  });
  ring.addEventListener("pointerup", cancel);
  ring.addEventListener("pointerleave", cancel);
  ring.addEventListener("contextmenu", (event) => event.preventDefault());
  return ring;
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
  if (buyMode && ownedCopies(card) === card.quantity) item.classList.add("owned");
  item.append(
    ...(buyMode ? [ownedRing(deck, card, board)] : []),
    quantity,
    name,
    ...badges,
    manaCost(card.manaCost ?? ""),
    ...(pricesShown() ? [rowPrice(card)] : []),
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

buyModeButton.addEventListener("click", () => {
  buyMode = !buyMode;
  localStorage.setItem("deckfall.buyMode", String(buyMode));
  renderBuyMode();
  renderShowCost();
  renderAgain();
});

hideOwned.addEventListener("change", () => {
  localStorage.setItem("deckfall.hideOwned", String(hideOwned.checked));
  renderAgain();
});

copyToBuy.addEventListener("click", async () => {
  const deck = current && activeDeck(current);
  if (!deck) return;
  try {
    await navigator.clipboard.writeText(formatToBuyList(deck));
    copyToBuy.textContent = "Copied";
  } catch {
    copyToBuy.textContent = "Could not copy";
  }
  setTimeout(() => (copyToBuy.textContent = "Copy list"), 1500);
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

const deckSelect = document.getElementById("deck-select");
const deleteDeck = document.getElementById("delete-deck");
const renameDeck = document.getElementById("rename-deck");
const renameForm = document.getElementById("rename-form");
const renameInput = document.getElementById("rename-input");
const header = document.querySelector("header");
const newDeckForm = document.getElementById("new-deck");
const newDeckName = document.getElementById("new-deck-name");
const summary = document.getElementById("summary");
const cardList = document.getElementById("cards");
const empty = document.getElementById("empty");
const sort = document.getElementById("sort");
const sortDirection = document.getElementById("sort-direction");

// The sort order is a view preference, kept per browser rather than per deck.
sort.value = localStorage.getItem("deckfall.sort") ?? "name";
let descending = localStorage.getItem("deckfall.sortDirection") === "desc";

const byName = (a, b) => a.name.localeCompare(b.name);

// Compares two cards by the chosen field, in the chosen direction.
function compare(a, b) {
  const direction = descending ? -1 : 1;
  if (sort.value === "name") return direction * byName(a, b);
  // Cards without a known mana value go last in either direction, and cards
  // with equal values stay in name order.
  if ((a.manaValue == null) !== (b.manaValue == null)) return a.manaValue == null ? 1 : -1;
  return direction * ((a.manaValue ?? 0) - (b.manaValue ?? 0)) || byName(a, b);
}

function renderSortDirection() {
  sortDirection.textContent = descending ? "↓" : "↑";
  sortDirection.title = descending ? "Descending; click for ascending" : "Ascending; click for descending";
  sortDirection.setAttribute("aria-label", descending ? "Sort descending" : "Sort ascending");
}
renderSortDirection();

// Categories in display order. A card with several types goes under the first
// of these that it has, in TYPE_PRECEDENCE order, so an Artifact Creature is a
// creature and an Artifact Land is a land. Two-faced cards use the front face.
const CATEGORIES = ["Creatures", "Planeswalkers", "Battles", "Artifacts", "Enchantments", "Instants", "Sorceries", "Lands", "Other", "Unknown"];
const TYPE_PRECEDENCE = [
  ["Creature", "Creatures"],
  ["Planeswalker", "Planeswalkers"],
  ["Battle", "Battles"],
  ["Land", "Lands"],
  ["Artifact", "Artifacts"],
  ["Enchantment", "Enchantments"],
  ["Instant", "Instants"],
  ["Sorcery", "Sorceries"],
];

function category(card) {
  if (card.typeLine == null) return "Unknown"; // Details not fetched yet.
  // Supertypes and types come before the "—" that starts the subtypes.
  const types = card.typeLine.split(" // ")[0].split(" — ")[0].split(" ");
  return TYPE_PRECEDENCE.find(([type]) => types.includes(type))?.[1] ?? "Other";
}

// The same page serves the toolbar popup and Firefox's sidebar (?panel).
document.body.classList.toggle("panel", new URLSearchParams(location.search).has("panel"));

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
    symbol.src = `https://svgs.scryfall.io/card-symbols/${part.slice(1, -1).replaceAll("/", "")}.svg`;
    symbol.alt = part;
    span.append(symbol);
  }
  return span;
}

function render(state) {
  const deck = DeckStore.activeDeck(state);

  deckSelect.replaceChildren(
    ...state.decks.map((d) => new Option(d.name, d.id, false, d.id === state.activeDeckId)),
  );
  deckSelect.disabled = renameDeck.disabled = deleteDeck.disabled = !deck;

  if (!deck) {
    summary.textContent = "No decks yet. Create one, or add a card and a deck is made for you.";
    cardList.replaceChildren();
    empty.hidden = true;
    return;
  }

  const sideboard = deck.sideboard ?? [];
  const total = count(deck.cards);
  // The total counts the main deck only, as deck sizes are usually given.
  summary.textContent =
    `${total} card${total === 1 ? "" : "s"}` + (sideboard.length ? ` · ${count(sideboard)} in sideboard` : "");
  empty.hidden = deck.cards.length + sideboard.length > 0;

  // Sorting before grouping keeps the chosen order within each category.
  const groups = Map.groupBy(deck.cards.toSorted(compare), category);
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

const count = (cards) => cards.reduce((sum, c) => sum + c.quantity, 0);

function categoryHeading(name, cards, extraClass = "") {
  const heading = document.createElement("li");
  heading.className = `category ${extraClass}`.trim();
  const quantity = document.createElement("span");
  quantity.textContent = count(cards);
  heading.append(name, quantity);
  return heading;
}

function rowButton(text, title, onClick) {
  const button = document.createElement("button");
  button.type = "button";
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

  const name = document.createElement(card.uri ? "a" : "span");
  name.className = "name";
  name.textContent = card.name;
  if (card.uri) {
    name.href = card.uri;
    name.target = "_blank";
  }

  item.append(
    quantity,
    name,
    manaCost(card.manaCost ?? ""),
    board === "sideboard"
      ? rowButton("↑", "Move one copy to the main deck", () => DeckStore.moveCard(deck.id, card.name, "sideboard", "cards"))
      : rowButton("↓", "Move one copy to the sideboard", () => DeckStore.moveCard(deck.id, card.name, "cards", "sideboard")),
    rowButton("+", "Add one copy", () => DeckStore.changeQuantity(deck.id, card.name, 1, board)),
    rowButton("−", "Remove one copy", () => DeckStore.changeQuantity(deck.id, card.name, -1, board)),
    rowButton("×", `Remove from ${board === "sideboard" ? "sideboard" : "deck"}`, () =>
      DeckStore.removeCard(deck.id, card.name, board),
    ),
  );
  return item;
}

deckSelect.addEventListener("change", () => DeckStore.setActiveDeck(deckSelect.value));

sort.addEventListener("change", async () => {
  localStorage.setItem("deckfall.sort", sort.value);
  render(await DeckStore.load());
});

sortDirection.addEventListener("click", async () => {
  descending = !descending;
  localStorage.setItem("deckfall.sortDirection", descending ? "desc" : "asc");
  renderSortDirection();
  render(await DeckStore.load());
});

// Renaming swaps the deck selector for a text field until saved or cancelled.
function showRename(renaming) {
  header.hidden = renaming;
  renameForm.hidden = !renaming;
}

renameDeck.addEventListener("click", async () => {
  const deck = DeckStore.activeDeck(await DeckStore.load());
  if (!deck) return;
  renameInput.value = deck.name;
  showRename(true);
  renameInput.select();
});

renameForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const name = renameInput.value.trim();
  if (name) await DeckStore.renameDeck(deckSelect.value, name);
  showRename(false);
});

document.getElementById("rename-cancel").addEventListener("click", () => showRename(false));
renameInput.addEventListener("keydown", (event) => {
  if (event.key === "Escape") {
    event.preventDefault(); // Keep the popup open.
    showRename(false);
  }
});

deleteDeck.addEventListener("click", async () => {
  const deck = DeckStore.activeDeck(await DeckStore.load());
  if (deck && confirm(`Delete "${deck.name}"?`)) DeckStore.deleteDeck(deck.id);
});

newDeckForm.addEventListener("submit", (event) => {
  event.preventDefault();
  DeckStore.createDeck(newDeckName.value.trim() || "Untitled deck");
  newDeckForm.reset();
});

const fetchStatus = document.getElementById("fetch-status");

function renderFetchStatus(status) {
  fetchStatus.hidden = !status;
  if (!status) return;
  const count = (n) => `${n} card${n === 1 ? "" : "s"}`;
  fetchStatus.className = status.state;
  fetchStatus.querySelector("span").textContent = {
    fetching: `Fetching details for ${count(status.total)} from Scryfall…`,
    done: `Updated details for ${count(status.total)}.`,
    failed: `Could not get details for ${count(status.failed)} from Scryfall. Deckfall tries again next time it loads.`,
  }[status.state];
  fetchStatus.querySelector("button").hidden = status.state === "fetching";
}

fetchStatus.querySelector("button").addEventListener("click", () => DeckStore.setFetchStatus(null));

DeckStore.load().then(render);
DeckStore.onChange(render);
DeckStore.loadFetchStatus().then(renderFetchStatus);
DeckStore.onFetchStatusChange(renderFetchStatus);

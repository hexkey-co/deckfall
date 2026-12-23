const deckSelect = document.getElementById("deck-select");
const deleteDeck = document.getElementById("delete-deck");
const newDeckForm = document.getElementById("new-deck");
const newDeckName = document.getElementById("new-deck-name");
const summary = document.getElementById("summary");
const cardList = document.getElementById("cards");
const empty = document.getElementById("empty");

// The same page serves the toolbar popup and Firefox's sidebar (?panel).
document.body.classList.toggle("panel", new URLSearchParams(location.search).has("panel"));

function render(state) {
  const deck = DeckStore.activeDeck(state);

  deckSelect.replaceChildren(
    ...state.decks.map((d) => new Option(d.name, d.id, false, d.id === state.activeDeckId)),
  );
  deckSelect.disabled = deleteDeck.disabled = !deck;

  if (!deck) {
    summary.textContent = "No decks yet. Create one, or add a card and a deck is made for you.";
    cardList.replaceChildren();
    empty.hidden = true;
    return;
  }

  const total = deck.cards.reduce((sum, c) => sum + c.quantity, 0);
  summary.textContent = `${total} card${total === 1 ? "" : "s"}`;
  empty.hidden = deck.cards.length > 0;

  cardList.replaceChildren(
    ...deck.cards.map((card) => {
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
      if (card.printing) {
        const printing = document.createElement("small");
        printing.textContent = card.printing;
        name.append(printing);
      }

      const minus = document.createElement("button");
      minus.type = "button";
      minus.textContent = "−";
      minus.title = "Remove one copy";
      minus.addEventListener("click", () => DeckStore.changeQuantity(deck.id, card.id, -1));

      const remove = document.createElement("button");
      remove.type = "button";
      remove.textContent = "×";
      remove.title = "Remove from deck";
      remove.addEventListener("click", () => DeckStore.removeCard(deck.id, card.id));

      item.append(quantity, name, minus, remove);
      return item;
    }),
  );
}

deckSelect.addEventListener("change", () => DeckStore.setActiveDeck(deckSelect.value));

deleteDeck.addEventListener("click", async () => {
  const deck = DeckStore.activeDeck(await DeckStore.load());
  if (deck && confirm(`Delete "${deck.name}"?`)) DeckStore.deleteDeck(deck.id);
});

newDeckForm.addEventListener("submit", (event) => {
  event.preventDefault();
  DeckStore.createDeck(newDeckName.value.trim() || "Untitled deck");
  newDeckForm.reset();
});

DeckStore.load().then(render);
DeckStore.onChange(render);

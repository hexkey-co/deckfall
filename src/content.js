// Adds a Deckfall button to every card on Scryfall search results and card
// pages. Clicking it adds one copy of that card to the active deck; the badge
// shows how many copies of the card, in any printing, the active deck holds.
// The button names the active deck: on card pages always, and in search
// results when hovered.

const CARD_ID_IN_IMAGE = /\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\./;

let activeCards = new Map(); // card name -> quantity in the active deck
let deckName = DeckStore.DEFAULT_DECK_NAME; // the deck a click adds to

// Scryfall titles card images "English Name (Set Name #123)", even for
// printings in other languages, so the name groups every printing.
function englishName(img) {
  return img?.title.replace(/\s*\([^()]*\)$/, "") || null;
}

function makeButton(card, extraClass) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = `deckfall-add ${extraClass}`;
  button.dataset.cardName = card.name;
  button.innerHTML =
    '<span class="deckfall-plus">+</span><span class="deckfall-deck"></span><span class="deckfall-count"></span>';
  button.addEventListener("click", async (event) => {
    event.preventDefault();
    event.stopPropagation();
    // Search results show only card images, so the rest comes from the API.
    const details = await DeckStore.fetchDetails([card.id]);
    DeckStore.addCard({ ...card, ...details.get(card.id) });
  });
  return button;
}

// Search results, sets, and other grid pages.
function decorateGridItem(item) {
  const id = item.dataset.cardId;
  const img = item.querySelector("img.card");
  const card = {
    id,
    name: englishName(img) ?? id,
    image: img?.src ?? null,
    uri: item.querySelector("a.card-grid-item-card")?.href ?? null,
  };
  item.append(makeButton(card, "deckfall-add-grid"));
}

// A single card's page.
function decorateCardProfile(profile) {
  const img = profile.querySelector(".card-image img.card");
  const id = img?.src.match(CARD_ID_IN_IMAGE)?.[1];
  const actions = profile.querySelector(".card-actions");
  if (!id || !actions) return;
  const card = {
    id,
    name: englishName(img) ?? id,
    image: img.src,
    uri: location.origin + location.pathname,
  };
  actions.append(makeButton(card, "deckfall-add-profile"));
}

function decorate(root) {
  for (const item of root.querySelectorAll(".card-grid-item[data-card-id]:not([data-deckfall])")) {
    item.dataset.deckfall = "";
    decorateGridItem(item);
  }
  for (const profile of root.querySelectorAll(".card-profile:not([data-deckfall])")) {
    profile.dataset.deckfall = "";
    decorateCardProfile(profile);
  }
  renderButtons();
}

// Only writes what changed: every write is a mutation the observer below sees.
function setText(element, text) {
  if (element.textContent !== text) element.textContent = text;
}

function renderButtons() {
  for (const button of document.querySelectorAll(".deckfall-add")) {
    const quantity = activeCards.get(button.dataset.cardName) ?? 0;
    setText(button.querySelector(".deckfall-count"), quantity > 0 ? String(quantity) : "");
    const profile = button.classList.contains("deckfall-add-profile");
    setText(button.querySelector(".deckfall-deck"), profile ? `Add to ${deckName}` : deckName);
    if (button.title !== `Add to ${deckName}`) button.title = `Add to ${deckName}`;
    button.classList.toggle("deckfall-in-deck", quantity > 0);
  }
}

function setState(state) {
  const deck = DeckStore.activeDeck(state);
  activeCards = new Map((deck?.cards ?? []).map((c) => [c.name, c.quantity]));
  deckName = deck?.name ?? DeckStore.DEFAULT_DECK_NAME;
  renderButtons();
}

DeckStore.load().then(setState);
DeckStore.onChange(setState);
decorate(document);
new MutationObserver(() => decorate(document)).observe(document.body, { childList: true, subtree: true });

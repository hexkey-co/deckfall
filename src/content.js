// Adds a Deckfall button to every card on Scryfall search results and card
// pages. Clicking it adds one copy of that printing to the active deck; the
// badge shows how many copies the active deck holds.

const CARD_ID_IN_IMAGE = /\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\./;

let activeCards = new Map(); // card id -> quantity in the active deck

// Scryfall titles card images "Name (Set Name #123)"; keep the printing part.
function printing(img) {
  return img?.title.match(/\(([^()]*)\)$/)?.[1] ?? null;
}

function makeButton(getCard, extraClass) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = `deckfall-add ${extraClass}`;
  button.title = "Add to Deckfall deck";
  button.innerHTML = '<span class="deckfall-plus">+</span><span class="deckfall-count"></span>';
  button.addEventListener("click", (event) => {
    event.preventDefault();
    event.stopPropagation();
    DeckStore.addCard(getCard());
  });
  return button;
}

// Search results, sets, and other grid pages.
function decorateGridItem(item) {
  const id = item.dataset.cardId;
  const button = makeButton(() => {
    const img = item.querySelector("img.card");
    return {
      id,
      name: item.querySelector(".card-grid-item-invisible-label")?.textContent.trim() ?? img?.alt ?? id,
      printing: printing(img),
      image: img?.src ?? null,
      uri: item.querySelector("a.card-grid-item-card")?.href ?? null,
    };
  }, "deckfall-add-grid");
  button.dataset.cardId = id;
  item.append(button);
}

// A single card's page.
function decorateCardProfile(profile) {
  const img = profile.querySelector(".card-image img.card");
  const id = img?.src.match(CARD_ID_IN_IMAGE)?.[1];
  const actions = profile.querySelector(".card-actions");
  if (!id || !actions) return;
  const button = makeButton(() => ({
    id,
    name: [...profile.querySelectorAll(".card-text-card-name")].map((n) => n.textContent.trim()).join(" // "),
    printing: printing(img),
    image: img.src,
    uri: location.origin + location.pathname,
  }), "deckfall-add-profile");
  button.dataset.cardId = id;
  button.querySelector(".deckfall-plus").textContent = "+ Add to Deckfall";
  actions.append(button);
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
  renderCounts();
}

function renderCounts() {
  for (const button of document.querySelectorAll(".deckfall-add")) {
    const quantity = activeCards.get(button.dataset.cardId) ?? 0;
    const text = quantity > 0 ? String(quantity) : "";
    const count = button.querySelector(".deckfall-count");
    // Only write on change: every write is a mutation the observer below sees.
    if (count.textContent !== text) count.textContent = text;
    button.classList.toggle("deckfall-in-deck", quantity > 0);
  }
}

function setState(state) {
  const deck = DeckStore.activeDeck(state);
  activeCards = new Map((deck?.cards ?? []).map((c) => [c.id, c.quantity]));
  renderCounts();
}

DeckStore.load().then(setState);
DeckStore.onChange(setState);
decorate(document);
new MutationObserver(() => decorate(document)).observe(document.body, { childList: true, subtree: true });

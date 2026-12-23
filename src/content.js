// Adds a Deckfall button to every card on Scryfall search results and card
// pages. Clicking it adds one copy of that card to the active deck; the badge
// shows how many copies of the card, in any printing, the active deck holds.

const CARD_ID_IN_IMAGE = /\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\./;

let activeCards = new Map(); // card name -> quantity in the active deck

// Scryfall titles card images "English Name (Set Name #123)", even for
// printings in other languages, so the name groups every printing.
function englishName(img) {
  return img?.title.replace(/\s*\([^()]*\)$/, "") || null;
}

// Search results show only card images, so details the page lacks come from
// Scryfall's API. Without them the card is still added.
async function fetchDetails(id) {
  try {
    const response = await fetch(`https://api.scryfall.com/cards/${id}`);
    if (!response.ok) return {};
    const data = await response.json();
    // Transform cards keep their cost on the faces; the back face has none.
    return { manaCost: data.mana_cost ?? data.card_faces?.[0]?.mana_cost ?? "" };
  } catch {
    return {};
  }
}

function makeButton(card, extraClass) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = `deckfall-add ${extraClass}`;
  button.title = "Add to Deckfall deck";
  button.dataset.cardName = card.name;
  button.innerHTML = '<span class="deckfall-plus">+</span><span class="deckfall-count"></span>';
  button.addEventListener("click", async (event) => {
    event.preventDefault();
    event.stopPropagation();
    DeckStore.addCard({ ...card, ...(await fetchDetails(card.id)) });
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
  const button = makeButton(card, "deckfall-add-profile");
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
    const quantity = activeCards.get(button.dataset.cardName) ?? 0;
    const text = quantity > 0 ? String(quantity) : "";
    const count = button.querySelector(".deckfall-count");
    // Only write on change: every write is a mutation the observer below sees.
    if (count.textContent !== text) count.textContent = text;
    button.classList.toggle("deckfall-in-deck", quantity > 0);
  }
}

function setState(state) {
  const deck = DeckStore.activeDeck(state);
  activeCards = new Map((deck?.cards ?? []).map((c) => [c.name, c.quantity]));
  renderCounts();
}

DeckStore.load().then(setState);
DeckStore.onChange(setState);
decorate(document);
new MutationObserver(() => decorate(document)).observe(document.body, { childList: true, subtree: true });

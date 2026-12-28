// Adds two Deckfall buttons to every card on Scryfall search results and card
// pages: one adds a copy of that card to the active deck's main deck, the
// other to its sideboard. Each badge shows how many copies of the card, in any
// printing, that board holds. The buttons sit on the card image, the same way
// on every page, and name the active deck when hovered.

import {
  activeDeck,
  addCard,
  type Board,
  type Card,
  DEFAULT_DECK_NAME,
  type Entry,
  setDetails,
  type State,
} from "./deck.ts";
import { details, fetchCard, pricesOf } from "./scryfall.ts";
import * as store from "./store.ts";

const CARD_ID_IN_IMAGE = /\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\./;

// Board ("cards" or "sideboard") -> card name -> quantity in the active deck.
let quantities: Record<Board, Map<string, number>> = { cards: new Map(), sideboard: new Map() };
let deckName = DEFAULT_DECK_NAME; // the deck a click adds to

// Scryfall titles card images "English Name (Set Name #123)", even for
// printings in other languages, so the name groups every printing.
function englishName(img: HTMLImageElement | null) {
  return img?.title.replace(/\s*\([^()]*\)$/, "") || null;
}

// A button that adds the card to a board: "cards" or "sideboard".
function makeButton(card: Card, board: Board) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "deckfall-add";
  button.dataset.cardName = card.name;
  button.dataset.board = board;
  button.innerHTML =
    '<span class="deckfall-plus"></span><span class="deckfall-deck"></span><span class="deckfall-count"></span>';
  // "+ SB" tells the sideboard button apart while its deck name is folded.
  button.querySelector(".deckfall-plus")!.textContent = board === "sideboard" ? "+ SB" : "+";
  button.addEventListener("click", async (event) => {
    event.preventDefault();
    event.stopPropagation();
    // Search results show only card images, so the rest comes from the API:
    // the card's details first, then its prices, which take slower searches.
    const data = await fetchCard(card.id);
    await store.update((s) => addCard(s, { ...card, ...(data && details(data)) }, board));
    if (!data) return;
    const prices = await pricesOf([data]);
    if (prices.size) await store.update((s) => setDetails(s, prices));
  });
  return button;
}

// Puts both buttons on a card image's container.
function addButtons(host: HTMLElement, card: Card) {
  const buttons = document.createElement("div");
  buttons.className = "deckfall-buttons";
  buttons.append(makeButton(card, "cards"), makeButton(card, "sideboard"));
  host.classList.add("deckfall-host");
  host.append(buttons);
}

// Search results, sets, and other grid pages.
function decorateGridItem(item: HTMLElement) {
  const id = item.dataset.cardId!; // the selector in decorate requires it
  const img = item.querySelector<HTMLImageElement>("img.card");
  const card = {
    id,
    name: englishName(img) ?? id,
    image: img?.src ?? null,
    uri: item.querySelector<HTMLAnchorElement>("a.card-grid-item-card")?.href ?? null,
  };
  addButtons(item, card);
}

// A single card's page, and each card in search results shown as Full.
function decorateCardProfile(profile: HTMLElement) {
  const image = profile.querySelector<HTMLElement>(".card-image");
  const img = image?.querySelector<HTMLImageElement>("img.card");
  const id = img?.src.match(CARD_ID_IN_IMAGE)?.[1];
  if (!image || !img || !id) return;
  const card = {
    id,
    name: englishName(img) ?? id,
    image: img.src,
    uri: location.origin + location.pathname,
  };
  addButtons(image, card);
}

function decorate(root: ParentNode) {
  for (const item of root.querySelectorAll<HTMLElement>(".card-grid-item[data-card-id]:not([data-deckfall])")) {
    item.dataset.deckfall = "";
    decorateGridItem(item);
  }
  for (const profile of root.querySelectorAll<HTMLElement>(".card-profile:not([data-deckfall])")) {
    profile.dataset.deckfall = "";
    decorateCardProfile(profile);
  }
  renderButtons();
}

// Only writes what changed: every write is a mutation the observer below sees.
function setText(element: Element, text: string) {
  if (element.textContent !== text) element.textContent = text;
}

function renderButtons() {
  for (const button of document.querySelectorAll<HTMLButtonElement>(".deckfall-add")) {
    const board = button.dataset.board as Board;
    const sideboard = board === "sideboard";
    const quantity = quantities[board].get(button.dataset.cardName!) ?? 0;
    setText(button.querySelector(".deckfall-count")!, quantity > 0 ? String(quantity) : "");
    const title = sideboard ? `Add to the ${deckName} sideboard` : `Add to ${deckName}`;
    setText(button.querySelector(".deckfall-deck")!, deckName);
    if (button.title !== title) button.title = title;
    button.classList.toggle("deckfall-in-deck", quantity > 0);
  }
}

function setState(state: State) {
  const deck = activeDeck(state);
  const counts = (entries: Entry[] | undefined) => new Map((entries ?? []).map((c) => [c.name, c.quantity]));
  quantities = { cards: counts(deck?.cards), sideboard: counts(deck?.sideboard) };
  deckName = deck?.name ?? DEFAULT_DECK_NAME;
  renderButtons();
}

store.load().then(setState);
store.onChange(setState);
decorate(document);
new MutationObserver(() => decorate(document)).observe(document.body, { childList: true, subtree: true });

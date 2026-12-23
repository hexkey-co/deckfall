// The deck state and every change Deckfall makes to it, as plain functions on
// the state object. store.js saves the result; nothing here touches storage.
//
//   { activeDeckId, decks: [{ id, name, cards: [entry], sideboard: [entry] }] }
//   entry: { id, name, manaCost, manaValue, typeLine, image, uri, quantity }
//
// cards is the main deck. Decks saved before sideboards existed have no
// sideboard property; boardOf treats it as empty. A board is named by its
// property: "cards" for the main deck, or "sideboard".
//
// A deck holds one entry per card name, whatever the printing; id, image, and
// uri come from the first printing added. manaCost is Scryfall's notation,
// such as "{1}{R} // {R}", manaValue its number, such as 2, and typeLine the
// card's types, such as "Creature — Human Wizard // Instant". All three are
// missing when the API could not be reached.

// The deck that adding a card creates when there is none.
export const DEFAULT_DECK_NAME = "My deck";

export const emptyState = () => ({ activeDeckId: null, decks: [] });

export function activeDeck(state) {
  return state.decks.find((d) => d.id === state.activeDeckId) ?? null;
}

const findDeck = (state, deckId) => state.decks.find((d) => d.id === deckId);

// A deck's entries on one board.
export function boardOf(deck, board) {
  return (deck[board] ??= []);
}

// Every entry in a deck, main deck first.
export function allCards(deck) {
  return [...deck.cards, ...(deck.sideboard ?? [])];
}

// The number of cards in a list of entries, counting every copy.
export const count = (cards) => cards.reduce((sum, c) => sum + c.quantity, 0);

// Whether a saved card lacks the details Scryfall's API provides.
export const lacksDetails = (card) => card.manaValue == null || card.typeLine == null;

// Adds an empty deck and makes it the active deck.
export function createDeck(state, name) {
  const deck = { id: crypto.randomUUID(), name, cards: [], sideboard: [] };
  state.decks.push(deck);
  state.activeDeckId = deck.id;
  return deck;
}

// Adds a deck holding the given entries and makes it the active deck.
export function importDeck(state, name, cards, sideboard) {
  Object.assign(createDeck(state, name), { cards, sideboard });
}

export function deleteDeck(state, deckId) {
  state.decks = state.decks.filter((d) => d.id !== deckId);
  if (state.activeDeckId === deckId) state.activeDeckId = state.decks[0]?.id ?? null;
}

export function renameDeck(state, deckId, name) {
  const deck = findDeck(state, deckId);
  if (deck) deck.name = name;
}

export function setActiveDeck(state, deckId) {
  state.activeDeckId = deckId;
}

// Adds one copy to a board of the active deck, creating a deck if there is none.
export function addCard(state, card, board = "cards") {
  const deck = activeDeck(state) ?? createDeck(state, DEFAULT_DECK_NAME);
  const entries = boardOf(deck, board);
  const entry = entries.find((c) => c.name === card.name);
  if (!entry) {
    entries.push({ ...card, quantity: 1 });
    return;
  }
  entry.quantity += 1;
  // Fill in details the entry lacks, such as when it was added offline.
  for (const [key, value] of Object.entries(card)) entry[key] ??= value;
}

// Changes a card's quantity on a board; the card leaves that board at zero.
export function changeQuantity(state, deckId, cardName, delta, board = "cards") {
  const deck = findDeck(state, deckId);
  const entries = deck && boardOf(deck, board);
  const entry = entries?.find((c) => c.name === cardName);
  if (!entry) return;
  entry.quantity += delta;
  if (entry.quantity <= 0) deck[board] = entries.filter((c) => c !== entry);
}

// Moves one copy of a card between boards, merging into any entry already on
// the target board.
export function moveCard(state, deckId, cardName, from, to) {
  const deck = findDeck(state, deckId);
  const source = deck && boardOf(deck, from);
  const entry = source?.find((c) => c.name === cardName);
  if (!entry) return;
  const target = boardOf(deck, to);
  const existing = target.find((c) => c.name === cardName);
  if (existing) existing.quantity += 1;
  else target.push({ ...entry, quantity: 1 });
  entry.quantity -= 1;
  if (entry.quantity <= 0) deck[from] = source.filter((c) => c !== entry);
}

export function removeCard(state, deckId, cardName, board = "cards") {
  const deck = findDeck(state, deckId);
  if (deck) deck[board] = boardOf(deck, board).filter((c) => c.name !== cardName);
}

// Applies a Map from Scryfall id to details, as scryfall.fetchDetails returns,
// to every entry of that card in every deck.
export function setDetails(state, detailsById) {
  for (const card of state.decks.flatMap(allCards)) {
    if (detailsById.has(card.id)) Object.assign(card, detailsById.get(card.id));
  }
}

// The deck state and every change Deckfall makes to it, as plain functions on
// the state object. store.ts saves the result; nothing here touches storage.
//
//   { activeDeckId, decks: [{ id, name, format, cards: [entry], sideboard: [entry] }] }
//   entry: { id, name, manaCost, manaValue, typeLine, legalities, deckLimit, gameChanger, prices, image, uri,
//            quantity, owned }
//
// cards is the main deck. Decks saved before sideboards existed have no
// sideboard property; boardOf treats it as empty. A board is named by its
// property: "cards" for the main deck, or "sideboard".
//
// A deck holds one entry per card name, whatever the printing; id, image, and
// uri come from the first printing added. manaCost is Scryfall's notation,
// such as "{1}{R} // {R}", manaValue its number, such as 2, and typeLine the
// card's types, such as "Creature — Human Wizard // Instant", and legalities
// its legality in each format Scryfall knows, such as { commander: "legal" }.
// deckLimit is what the card's text says about its copies in a deck,
// gameChanger whether it is on Commander's Game Changers list, and prices its
// cheapest printing's price at each store (see prices.ts). All are missing
// when the API could not be reached; legalities, deckLimit, gameChanger, and
// prices are also missing for cards saved before Deckfall kept them.
//
// owned is how many of the entry's copies the player has, for the purchase
// list; missing means none.
//
// format is Scryfall's key for the format the deck is built for, such as
// "commander", or missing for a deck without one.

import type { Prices } from "./prices.ts";

// A card as Scryfall describes it. The details are missing for cards added
// while Scryfall's API could not be reached.
export interface Card extends Partial<CardDetails> {
  id: string; // Scryfall's id of the printing first added
  name: string;
  image?: string | null;
  uri?: string | null; // the card's page on Scryfall
}

export interface CardDetails {
  manaCost: string;
  manaValue: number | null;
  typeLine: string | null;
  legalities: Partial<Record<string, Legality>>;
  // How many copies the card's own text allows in a deck, such as 7 for Seven
  // Dwarves, or "any" for Relentless Rats; null for cards whose text says
  // nothing, which the format's limit covers.
  deckLimit: number | "any" | null;
  gameChanger: boolean;
  // The cheapest printing's price at each store. Missing when the prices
  // could not be fetched with the rest.
  prices?: Prices;
}

// Scryfall's word for whether a card may be played in a format.
export type Legality = "legal" | "not_legal" | "restricted" | "banned";

// A card in a deck, with the number of copies.
export interface Entry extends Card {
  quantity: number;
  owned?: number; // copies the player has, at most quantity
}

// How many of an entry's copies the player has.
export const ownedCopies = (entry: Entry) => Math.min(entry.owned ?? 0, entry.quantity);

export interface Deck {
  id: string;
  name: string;
  format?: string | null;
  cards: Entry[];
  sideboard?: Entry[];
}

export interface State {
  activeDeckId: string | null;
  decks: Deck[];
  // The last deck deleted, kept so the deletion can be undone, even after the
  // popup closes. Missing when no deck has been deleted.
  recentlyDeleted?: DeletedDeck | null;
}

// A deleted deck, where it was in the deck list, and when it was deleted, in
// milliseconds since 1970.
export interface DeletedDeck {
  deck: Deck;
  index: number;
  deletedAt: number;
}

// How long a deleted deck can be brought back.
export const RESTORE_FOR = 24 * 60 * 60 * 1000; // one day, in milliseconds

export type Board = "cards" | "sideboard";

// The deck that adding a card creates when there is none.
export const DEFAULT_DECK_NAME = "My deck";

export const emptyState = (): State => ({ activeDeckId: null, decks: [] });

export function activeDeck(state: State): Deck | null {
  return state.decks.find((d) => d.id === state.activeDeckId) ?? null;
}

const findDeck = (state: State, deckId: string) => state.decks.find((d) => d.id === deckId);

// A deck's entries on one board.
export function boardOf(deck: Deck, board: Board): Entry[] {
  return (deck[board] ??= []);
}

// Every entry in a deck, main deck first.
export function allCards(deck: Deck): Entry[] {
  return [...deck.cards, ...(deck.sideboard ?? [])];
}

// The number of cards in a list of entries, counting every copy.
export const count = (cards: Entry[]) => cards.reduce((sum, c) => sum + c.quantity, 0);

// Whether a saved card lacks the details Scryfall's API provides.
export const lacksDetails = (card: Card) =>
  card.manaValue == null ||
  card.typeLine == null ||
  card.legalities == null ||
  card.deckLimit === undefined ||
  card.gameChanger === undefined ||
  card.prices === undefined;

// Adds an empty deck and makes it the active deck.
export function createDeck(state: State, name: string): Deck {
  const deck: Deck = { id: crypto.randomUUID(), name, cards: [], sideboard: [] };
  state.decks.push(deck);
  state.activeDeckId = deck.id;
  return deck;
}

// Adds a deck holding the given entries and makes it the active deck.
export function importDeck(state: State, name: string, cards: Entry[], sideboard: Entry[], format?: string | null) {
  Object.assign(createDeck(state, name), { cards, sideboard, ...(format && { format }) });
}

// Deletes a deck, keeping it as the recently deleted deck in place of any
// deleted before, and returns it.
export function deleteDeck(state: State, deckId: string, now = Date.now()): DeletedDeck | null {
  const index = state.decks.findIndex((d) => d.id === deckId);
  if (index === -1) return null;
  const [deck] = state.decks.splice(index, 1);
  if (state.activeDeckId === deckId) state.activeDeckId = state.decks[0]?.id ?? null;
  return (state.recentlyDeleted = { deck: deck!, index, deletedAt: now });
}

// The recently deleted deck, while it can still be brought back.
export function deletedDeck(state: State, now = Date.now()): DeletedDeck | null {
  const deleted = state.recentlyDeleted;
  return deleted && now - deleted.deletedAt < RESTORE_FOR ? deleted : null;
}

// Brings back the recently deleted deck where it was in the deck list and
// makes it the active deck. Returns whether there was one to bring back.
export function restoreDeck(state: State, now = Date.now()): boolean {
  const deleted = deletedDeck(state, now);
  state.recentlyDeleted = null;
  if (!deleted) return false;
  state.decks.splice(Math.min(deleted.index, state.decks.length), 0, deleted.deck);
  state.activeDeckId = deleted.deck.id;
  return true;
}

export function renameDeck(state: State, deckId: string, name: string) {
  const deck = findDeck(state, deckId);
  if (deck) deck.name = name;
}

// Sets the format a deck is built for; null clears it.
export function setFormat(state: State, deckId: string, format: string | null) {
  const deck = findDeck(state, deckId);
  if (deck) deck.format = format;
}

export function setActiveDeck(state: State, deckId: string) {
  state.activeDeckId = deckId;
}

// Adds one copy to a board of the active deck, creating a deck if there is none.
export function addCard(state: State, card: Card, board: Board = "cards") {
  const deck = activeDeck(state) ?? createDeck(state, DEFAULT_DECK_NAME);
  addCopies(deck, board, card, 1);
}

// Adds copies of a card to a board, joining any entry of the same name.
function addCopies(deck: Deck, board: Board, card: Card, quantity: number) {
  const entries = boardOf(deck, board);
  const entry = entries.find((c) => c.name === card.name);
  if (!entry) {
    entries.push({ ...card, quantity });
    return;
  }
  entry.quantity += quantity;
  // Fill in details the entry lacks, such as when it was added offline.
  const missing = Object.entries(card).filter(([key]) => entry[key as keyof Card] == null);
  Object.assign(entry, Object.fromEntries(missing));
}

// Adds a list's entries to a deck's boards, joining cards it already holds.
export function extendDeck(state: State, deckId: string, cards: Entry[], sideboard: Entry[]) {
  const deck = findDeck(state, deckId);
  if (!deck) return;
  for (const { quantity, ...card } of cards) addCopies(deck, "cards", card, quantity);
  for (const { quantity, ...card } of sideboard) addCopies(deck, "sideboard", card, quantity);
}

// A card taken off a board, with the copies it had and where it was, so it
// can be put back.
export interface Removal {
  deckId: string;
  board: Board;
  entry: Entry;
  index: number;
}

// Takes an entry off its board and says what was removed.
function takeOff(deck: Deck, board: Board, entry: Entry, quantity: number): Removal {
  const entries = boardOf(deck, board);
  const index = entries.indexOf(entry);
  deck[board] = entries.filter((c) => c !== entry);
  return { deckId: deck.id, board, entry: { ...entry, quantity }, index };
}

// Changes a card's quantity on a board; the card leaves that board at zero,
// which returns the removal.
export function changeQuantity(
  state: State,
  deckId: string,
  cardName: string,
  delta: number,
  board: Board = "cards",
): Removal | null {
  const deck = findDeck(state, deckId);
  if (!deck) return null;
  const entry = boardOf(deck, board).find((c) => c.name === cardName);
  if (!entry) return null;
  const before = entry.quantity;
  entry.quantity += delta;
  if (entry.owned) entry.owned = ownedCopies(entry);
  return entry.quantity <= 0 ? takeOff(deck, board, entry, before) : null;
}

// Moves one copy of a card between boards, merging into any entry already on
// the target board.
export function moveCard(state: State, deckId: string, cardName: string, from: Board, to: Board) {
  const deck = findDeck(state, deckId);
  if (!deck) return;
  const source = boardOf(deck, from);
  const entry = source.find((c) => c.name === cardName);
  if (!entry) return;
  const target = boardOf(deck, to);
  const existing = target.find((c) => c.name === cardName);
  // The copies the player has stay counted: an owned copy moves only when
  // every copy left behind is owned too.
  const ownedBefore = ownedCopies(entry);
  entry.quantity -= 1;
  if (entry.owned) entry.owned = ownedCopies(entry);
  const movedOwned = ownedBefore - ownedCopies(entry);
  if (existing) {
    existing.quantity += 1;
    if (movedOwned) existing.owned = ownedCopies(existing) + movedOwned;
  } else {
    const { owned: _, ...card } = entry;
    target.push({ ...card, quantity: 1, ...(movedOwned && { owned: movedOwned }) });
  }
  if (entry.quantity <= 0) deck[from] = source.filter((c) => c !== entry);
}

export function removeCard(state: State, deckId: string, cardName: string, board: Board = "cards"): Removal | null {
  const deck = findDeck(state, deckId);
  const entry = deck && boardOf(deck, board).find((c) => c.name === cardName);
  return deck && entry ? takeOff(deck, board, entry, entry.quantity) : null;
}

// Puts a removed card back where it was. Copies added to that board since
// join it; nothing happens when its deck has been deleted.
export function restoreCard(state: State, removal: Removal) {
  const deck = findDeck(state, removal.deckId);
  if (!deck) return;
  const entries = boardOf(deck, removal.board);
  const existing = entries.find((c) => c.name === removal.entry.name);
  if (existing) {
    const owned = ownedCopies(existing) + ownedCopies(removal.entry);
    existing.quantity += removal.entry.quantity;
    if (owned) existing.owned = owned;
  } else entries.splice(removal.index, 0, { ...removal.entry });
}

// Sets how many copies of a card on a board the player has, from none to all.
export function setOwned(state: State, deckId: string, cardName: string, board: Board, owned: number) {
  const entry = findDeck(state, deckId)?.[board]?.find((c) => c.name === cardName);
  if (entry) entry.owned = Math.max(0, Math.min(owned, entry.quantity));
}

// Applies a Map from Scryfall id to details, as scryfall.fetchDetails returns,
// to every entry of that card in every deck.
export function setDetails(state: State, detailsById: Map<string, Partial<CardDetails>>) {
  for (const card of state.decks.flatMap(allCards)) {
    if (detailsById.has(card.id)) Object.assign(card, detailsById.get(card.id));
  }
}

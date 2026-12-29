import assert from "node:assert/strict";
import { test } from "node:test";
import {
  activeDeck,
  addCard,
  changeQuantity,
  createDeck,
  type Deck,
  deleteDeck,
  deletedDeck,
  RESTORE_FOR,
  restoreDeck,
  emptyState,
  extendDeck,
  moveCard,
  removeCard,
  restoreCard,
  setOwned,
  ownedCopies,
  setActiveDeck,
  setDetails,
  type State,
} from "../src/deck.ts";

const bolt = { id: "bolt-m10", name: "Lightning Bolt" };

// A state with one active deck holding the given boards.
function withDeck(deck: Partial<Deck> = {}): State {
  return { activeDeckId: "d1", decks: [{ id: "d1", name: "Doran", cards: [], sideboard: [], ...deck }] };
}

test("adding a card with no decks creates My deck and makes it active", () => {
  const state = emptyState();
  addCard(state, bolt);
  const deck = activeDeck(state);
  assert.equal(deck?.name, "My deck");
  assert.deepEqual(deck?.cards, [{ ...bolt, quantity: 1 }]);
});

test("another printing of a card adds to its entry, keeping the first printing", () => {
  const state = withDeck();
  addCard(state, bolt);
  addCard(state, { id: "bolt-2xm", name: "Lightning Bolt", image: "2xm.jpg" });
  assert.deepEqual(state.decks[0]!.cards, [{ ...bolt, image: "2xm.jpg", quantity: 2 }]);
});

test("adding again fills in details the entry lacks without replacing the ones it has", () => {
  const state = withDeck({ cards: [{ ...bolt, manaCost: "{R}", quantity: 1 }] });
  addCard(state, { ...bolt, manaCost: "{9}", manaValue: 1, typeLine: "Instant" });
  assert.deepEqual(state.decks[0]!.cards[0], { ...bolt, manaCost: "{R}", manaValue: 1, typeLine: "Instant", quantity: 2 });
});

test("the main deck and the sideboard keep separate entries for the same card", () => {
  const state = withDeck();
  addCard(state, bolt);
  addCard(state, bolt, "sideboard");
  addCard(state, bolt, "sideboard");
  assert.equal(state.decks[0]!.cards[0]!.quantity, 1);
  assert.equal(state.decks[0]!.sideboard![0]!.quantity, 2);
});

test("lowering a quantity to zero removes the card from that board only", () => {
  const state = withDeck({ cards: [{ ...bolt, quantity: 1 }], sideboard: [{ ...bolt, quantity: 3 }] });
  changeQuantity(state, "d1", "Lightning Bolt", -1, "sideboard");
  assert.equal(state.decks[0]!.sideboard![0]!.quantity, 2);
  changeQuantity(state, "d1", "Lightning Bolt", -1);
  assert.deepEqual(state.decks[0]!.cards, []);
  assert.equal(state.decks[0]!.sideboard![0]!.quantity, 2);
});

test("moving a copy merges into the target entry and empties the source at zero", () => {
  const state = withDeck({ cards: [{ ...bolt, quantity: 1 }], sideboard: [{ ...bolt, quantity: 2 }] });
  moveCard(state, "d1", "Lightning Bolt", "cards", "sideboard");
  assert.deepEqual(state.decks[0]!.cards, []);
  assert.deepEqual(state.decks[0]!.sideboard, [{ ...bolt, quantity: 3 }]);
});

test("moving to the sideboard works for decks saved before sideboards existed", () => {
  const state: State = { activeDeckId: "d1", decks: [{ id: "d1", name: "Old", cards: [{ ...bolt, quantity: 2 }] }] };
  moveCard(state, "d1", "Lightning Bolt", "cards", "sideboard");
  assert.deepEqual(state.decks[0]!.cards, [{ ...bolt, quantity: 1 }]);
  assert.deepEqual(state.decks[0]!.sideboard, [{ ...bolt, quantity: 1 }]);
});

test("removing a card clears it from one board", () => {
  const state = withDeck({ cards: [{ ...bolt, quantity: 4 }], sideboard: [{ ...bolt, quantity: 1 }] });
  removeCard(state, "d1", "Lightning Bolt");
  assert.deepEqual(state.decks[0]!.cards, []);
  assert.equal(state.decks[0]!.sideboard!.length, 1);
});

test("deleting the active deck activates the first remaining deck; deleting another keeps it", () => {
  const state = emptyState();
  const first = createDeck(state, "First");
  const second = createDeck(state, "Second");
  const third = createDeck(state, "Third");
  deleteDeck(state, second.id);
  assert.equal(state.activeDeckId, third.id);
  deleteDeck(state, third.id);
  assert.equal(state.activeDeckId, first.id);
  deleteDeck(state, first.id);
  assert.equal(state.activeDeckId, null);
});

test("details apply by Scryfall id to every deck and board holding that printing", () => {
  const state = withDeck({ cards: [{ ...bolt, quantity: 1 }], sideboard: [{ ...bolt, quantity: 1 }] });
  state.decks.push({ id: "d2", name: "Other", cards: [{ ...bolt, quantity: 2 }, { id: "x", name: "Negate", quantity: 1 }] });
  setDetails(state, new Map([[bolt.id, { manaCost: "{R}", manaValue: 1, typeLine: "Instant", legalities: {}, deckLimit: null, gameChanger: false }]]));
  const typeLines = state.decks.flatMap((d) => [...d.cards, ...(d.sideboard ?? [])]).map((c) => c.typeLine);
  assert.deepEqual(typeLines, ["Instant", "Instant", "Instant", undefined]);
});

const negate = { id: "negate", name: "Negate" };
const duress = { id: "duress", name: "Duress" };

test("undoing a removal puts the card back in its place with all its copies", () => {
  const state = withDeck({ cards: [{ ...negate, quantity: 1 }, { ...bolt, quantity: 3 }, { ...duress, quantity: 2 }] });
  const removal = removeCard(state, "d1", "Lightning Bolt");
  assert.deepEqual(state.decks[0]!.cards.map((c) => c.name), ["Negate", "Duress"]);
  restoreCard(state, removal!);
  assert.deepEqual(state.decks[0]!.cards, [{ ...negate, quantity: 1 }, { ...bolt, quantity: 3 }, { ...duress, quantity: 2 }]);
});

test("lowering the last copy is a removal that undo reverses; other changes are not", () => {
  const state = withDeck({ cards: [{ ...bolt, quantity: 2 }], sideboard: [{ ...negate, quantity: 1 }] });
  assert.equal(changeQuantity(state, "d1", "Lightning Bolt", -1), null);
  assert.equal(changeQuantity(state, "d1", "Lightning Bolt", 1), null);
  const removal = changeQuantity(state, "d1", "Negate", -1, "sideboard");
  assert.deepEqual(removal, { deckId: "d1", board: "sideboard", entry: { ...negate, quantity: 1 }, index: 0 });
  assert.deepEqual(state.decks[0]!.sideboard, []);
  restoreCard(state, removal!);
  assert.deepEqual(state.decks[0]!.sideboard, [{ ...negate, quantity: 1 }]);
  assert.equal(removeCard(state, "d1", "Not in the deck"), null);
});

test("undo adds back to copies added since, and does nothing once the deck is gone", () => {
  const state = withDeck({ cards: [{ ...bolt, quantity: 3 }] });
  const removal = removeCard(state, "d1", "Lightning Bolt")!;
  addCard(state, bolt);
  restoreCard(state, removal);
  assert.deepEqual(state.decks[0]!.cards, [{ ...bolt, quantity: 4 }]);

  deleteDeck(state, "d1");
  restoreCard(state, removal);
  assert.deepEqual(state.decks, []);
});

test("a deleted deck comes back in its place, with its cards, as the active deck", () => {
  const state = emptyState();
  const first = createDeck(state, "First");
  const second = createDeck(state, "Second");
  second.cards.push({ ...bolt, quantity: 4 });
  second.format = "modern";
  createDeck(state, "Third");
  setActiveDeck(state, second.id);
  const kept = structuredClone(second);

  const deleted = deleteDeck(state, second.id, 1_000);
  assert.deepEqual(deleted, { deck: kept, index: 1, deletedAt: 1_000 });
  assert.deepEqual(state.decks.map((d) => d.name), ["First", "Third"]);
  assert.equal(state.activeDeckId, first.id);

  assert.ok(restoreDeck(state, 2_000));
  assert.deepEqual(state.decks.map((d) => d.name), ["First", "Second", "Third"]);
  assert.deepEqual(state.decks[1], kept);
  assert.equal(state.activeDeckId, second.id);
  // It comes back once.
  assert.ok(!restoreDeck(state, 3_000));
  assert.equal(state.decks.length, 3);
});

test("only the last deleted deck comes back, and only within a day", () => {
  const state = emptyState();
  const first = createDeck(state, "First");
  const second = createDeck(state, "Second");
  deleteDeck(state, first.id, 0);
  deleteDeck(state, second.id, 10);
  assert.equal(deletedDeck(state, 10 + RESTORE_FOR - 1)?.deck.name, "Second");
  assert.equal(deletedDeck(state, 10 + RESTORE_FOR), null);
  assert.ok(!restoreDeck(state, 10 + RESTORE_FOR));
  assert.deepEqual(state.decks, []);
});

test("a deck deleted from the end comes back at the end, even if decks were deleted since", () => {
  const state = emptyState();
  createDeck(state, "First");
  const second = createDeck(state, "Second");
  const third = createDeck(state, "Third");
  const deleted = deleteDeck(state, third.id, 0)!;
  state.decks = state.decks.filter((d) => d.id !== second.id); // gone some other way
  state.recentlyDeleted = deleted;
  assert.ok(restoreDeck(state, 1));
  assert.deepEqual(state.decks.map((d) => d.name), ["First", "Third"]);
});

test("extending a deck adds a list's copies to each board, joining cards it already holds", () => {
  const state = withDeck({ cards: [{ ...bolt, quantity: 2 }], sideboard: [{ ...negate, quantity: 1 }] });
  state.decks.push({ id: "d2", name: "Other", cards: [], sideboard: [] });
  extendDeck(
    state,
    "d1",
    [{ ...bolt, id: "bolt-2xm", typeLine: "Instant", quantity: 2 }, { ...duress, quantity: 1 }],
    [{ ...negate, quantity: 2 }, { ...bolt, quantity: 1 }],
  );
  assert.deepEqual(state.decks[0]!.cards, [{ ...bolt, typeLine: "Instant", quantity: 4 }, { ...duress, quantity: 1 }]);
  assert.deepEqual(state.decks[0]!.sideboard, [{ ...negate, quantity: 3 }, { ...bolt, quantity: 1 }]);
  assert.deepEqual(state.decks[1]!.cards, []); // only the named deck changes
  assert.equal(state.activeDeckId, "d1");
});

test("owned copies stay counted when copies move, leave, or come back", () => {
  const state = withDeck({ cards: [{ ...bolt, quantity: 4 }] });
  const deck = activeDeck(state)!;
  setOwned(state, "d1", bolt.name, "cards", 9); // no more than the deck holds
  assert.equal(ownedCopies(deck.cards[0]!), 4);
  setOwned(state, "d1", bolt.name, "cards", 1);

  // Unowned copies move first: one of four owned, so the moved copy is not.
  moveCard(state, "d1", bolt.name, "cards", "sideboard");
  assert.deepEqual([ownedCopies(deck.cards[0]!), ownedCopies(deck.sideboard![0]!)], [1, 0]);
  moveCard(state, "d1", bolt.name, "cards", "sideboard");
  moveCard(state, "d1", bolt.name, "cards", "sideboard");
  // Now the last main-deck copy is the owned one, and it moves with its card.
  moveCard(state, "d1", bolt.name, "cards", "sideboard");
  assert.equal(deck.cards.length, 0);
  assert.deepEqual([deck.sideboard![0]!.quantity, ownedCopies(deck.sideboard![0]!)], [4, 1]);

  // Fewer copies than owned lowers the owned count, and adding back does not raise it.
  setOwned(state, "d1", bolt.name, "sideboard", 3);
  changeQuantity(state, "d1", bolt.name, -2, "sideboard");
  changeQuantity(state, "d1", bolt.name, 2, "sideboard");
  assert.equal(ownedCopies(deck.sideboard![0]!), 2);

  // Undoing a removal brings its owned copies back with it.
  const removal = removeCard(state, "d1", bolt.name, "sideboard")!;
  restoreCard(state, removal);
  assert.equal(ownedCopies(deck.sideboard![0]!), 2);
});

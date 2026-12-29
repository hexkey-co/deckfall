import assert from "node:assert/strict";
import { test } from "node:test";
import type { Deck, Entry } from "../src/deck.ts";
import { describeIllegality, formatByName, gameChangers, illegalCards, illegality, isGameChanger } from "../src/formats.ts";
import { parseDeckLimit } from "../src/scryfall.ts";

const solRing: Entry = {
  id: "sol",
  name: "Sol Ring",
  legalities: { commander: "legal", vintage: "restricted", legacy: "banned", modern: "not_legal" },
  quantity: 1,
};
const bolt: Entry = { id: "b", name: "Lightning Bolt", legalities: { legacy: "legal", vintage: "legal" }, quantity: 4 };

const deckIn = (format: string | null, cards: Entry[], sideboard: Entry[] = []): Deck => ({
  id: "d",
  name: "Test",
  format,
  cards,
  sideboard,
});

test("a card is illegal when the format bans it or never allowed it", () => {
  assert.equal(illegality(deckIn("legacy", [solRing]), solRing), "banned");
  assert.equal(illegality(deckIn("modern", [solRing]), solRing), "not_legal");
  assert.equal(illegality(deckIn("commander", [solRing]), solRing), null);
});

test("a restricted card is allowed once, counting copies on both boards", () => {
  assert.equal(illegality(deckIn("vintage", [solRing]), solRing), null);
  const two = { ...solRing, quantity: 2 };
  assert.equal(illegality(deckIn("vintage", [two]), two), "restricted");
  // One in the main deck and one in the sideboard is two copies.
  const side = { ...solRing };
  const split = deckIn("vintage", [solRing], [side]);
  assert.equal(illegality(split, solRing), "restricted");
  assert.equal(illegality(split, side), "restricted");
  // Other cards' copies do not count, and legal cards have no limit here.
  const vintage = deckIn("vintage", [solRing, bolt]);
  assert.equal(illegality(vintage, solRing), null);
  assert.equal(illegality(vintage, bolt), null);
});

test("nothing is illegal without a format or before legalities are fetched", () => {
  assert.equal(illegality(deckIn(null, [solRing]), solRing), null);
  const unfetched = { id: "x", name: "Mana Crypt", quantity: 1 };
  assert.equal(illegality(deckIn("legacy", [unfetched]), unfetched), null);
  // A format Scryfall did not report for this card stays unmarked.
  assert.equal(illegality(deckIn("pauper", [solRing]), solRing), null);
});

test("a deck's illegal cards come from both boards, judged by the deck's format", () => {
  const negate: Entry = { id: "n", name: "Negate", legalities: { legacy: "legal" }, quantity: 2 };
  const deck = deckIn("legacy", [bolt, solRing], [negate, { ...solRing }]);
  assert.deepEqual(
    illegalCards(deck).map((c) => c.name),
    ["Sol Ring", "Sol Ring"],
  );
  assert.deepEqual(illegalCards({ ...deck, format: "commander" }), []);
  assert.deepEqual(illegalCards({ ...deck, format: null }), []);
});

// A fetched card legal in every format used here, with the given type line
// and what its text says about copies.
const fetched = (name: string, quantity: number, typeLine = "Creature", deckLimit: Entry["deckLimit"] = null): Entry => ({
  id: name,
  name,
  typeLine,
  deckLimit,
  legalities: { modern: "legal", commander: "legal", vintage: "legal" },
  quantity,
});

test("constructed formats allow four copies, counting the sideboard", () => {
  const four = fetched("Lightning Bolt", 4);
  assert.equal(illegality(deckIn("modern", [four]), four), null);
  const main = fetched("Lightning Bolt", 3);
  const side = fetched("Lightning Bolt", 2);
  const deck = deckIn("modern", [main], [side]);
  assert.equal(illegality(deck, main), "too_many");
  assert.equal(illegality(deck, side), "too_many");
});

test("Commander allows one copy of each card", () => {
  const one = fetched("Sol Ring", 1);
  assert.equal(illegality(deckIn("commander", [one]), one), null);
  const two = fetched("Sol Ring", 2);
  assert.equal(illegality(deckIn("commander", [two]), two), "too_many");
});

test("Commander has no sideboard: its copies do not count, and only bans apply to it", () => {
  const main = fetched("Sol Ring", 1);
  const considered = fetched("Sol Ring", 1);
  const deck = deckIn("commander", [main], [considered]);
  assert.equal(illegality(deck, main), null);
  assert.equal(illegality(deck, considered), null);
  // Two copies on the sideboard alone are not in the deck either.
  const twoConsidered = fetched("Arcane Signet", 2);
  assert.equal(illegality(deckIn("commander", [], [twoConsidered]), twoConsidered), null);
  // Too many in the deck marks the deck's row, not the one being considered.
  const twoInDeck = fetched("Sol Ring", 2);
  const overDeck = deckIn("commander", [twoInDeck], [considered]);
  assert.equal(illegality(overDeck, twoInDeck), "too_many");
  assert.equal(illegality(overDeck, considered), null);
  // A banned card is still marked there, so it is not moved into the deck.
  const crypt: Entry = { ...fetched("Mana Crypt", 1), legalities: { commander: "banned" } };
  assert.equal(illegality(deckIn("commander", [], [crypt]), crypt), "banned");
});

test("basic lands and cards that say any number have no limit; others allow what their text says", () => {
  const forests = fetched("Snow-Covered Forest", 30, "Basic Snow Land — Forest");
  const rats = fetched("Relentless Rats", 20, "Creature — Rat", "any");
  const dwarves = fetched("Seven Dwarves", 7, "Creature — Dwarf", 7);
  const eightDwarves = fetched("Seven Dwarves", 8, "Creature — Dwarf", 7);
  for (const card of [forests, rats, dwarves]) assert.equal(illegality(deckIn("commander", [card]), card), null, card.name);
  assert.equal(illegality(deckIn("commander", [eightDwarves]), eightDwarves), "too_many");
  // A nonbasic land, even one named like a basic type, keeps the limit.
  const fields = fetched("Forest Fields", 5, "Land — Forest Plains");
  assert.equal(illegality(deckIn("modern", [fields]), fields), "too_many");
});

test("copy limits wait for the card's details", () => {
  // Saved before Deckfall kept deckLimit: it could be Relentless Rats.
  const old = { ...fetched("Relentless Rats", 20), deckLimit: undefined };
  assert.equal(illegality(deckIn("commander", [old]), old), null);
});

test("the reason names the format and the limit", () => {
  const reason = (format: string, card: Entry, sideboard: Entry[] = []) => describeIllegality(deckIn(format, [card], sideboard), card);
  assert.equal(reason("legacy", solRing), "Banned in Legacy");
  assert.equal(reason("modern", solRing), "Not legal in Modern");
  assert.equal(reason("vintage", { ...solRing, quantity: 2 }), "Restricted in Vintage: one copy at most, counting the sideboard");
  assert.equal(reason("commander", fetched("Sol Ring", 2)), "Commander allows one copy at most");
  assert.equal(reason("modern", fetched("Lightning Bolt", 5)), "Modern allows 4 copies at most, counting the sideboard");
  assert.equal(reason("commander", fetched("Seven Dwarves", 8, "Creature", 7)), "Commander allows 7 copies at most");
  assert.equal(reason("commander", solRing), null);
});

test("a card's text gives its own copy limit", () => {
  assert.equal(parseDeckLimit("A deck can have any number of cards named Relentless Rats."), "any");
  assert.equal(parseDeckLimit("A deck can have up to seven cards named Seven Dwarves.\nSeven Dwarves gets +1/+1"), 7);
  assert.equal(parseDeckLimit("A deck can have up to nine cards named Nazgûl."), 9);
  assert.equal(parseDeckLimit("Lightning Bolt deals 3 damage to any target."), null);
});

test("Game Changers count only in Commander, and not on the sideboard", () => {
  const rhystic: Entry = { ...fetched("Rhystic Study", 1), gameChanger: true };
  const tutor: Entry = { ...fetched("Demonic Tutor", 1), gameChanger: true };
  const ring: Entry = { ...fetched("Sol Ring", 1), gameChanger: false };
  const deck = deckIn("commander", [rhystic, ring, tutor], [{ ...rhystic }, { ...fetched("Cyclonic Rift", 1), gameChanger: true }]);
  assert.deepEqual(gameChangers(deck), ["Rhystic Study", "Demonic Tutor"]);
  assert.ok(isGameChanger(deck, deck.sideboard![1]!)); // still marked while being considered
  assert.ok(!isGameChanger(deck, ring));
  // Game Changers are a Commander list; other formats do not mark them.
  assert.deepEqual(gameChangers({ ...deck, format: "legacy" }), []);
  assert.deepEqual(gameChangers({ ...deck, format: null }), []);
  // They are legal: being one does not make a card illegal.
  assert.deepEqual(illegalCards(deck), []);
});

test("formats are found by the names other sites give them, in any case", () => {
  assert.equal(formatByName("Commander"), "commander");
  assert.equal(formatByName(" penny dreadful "), "penny");
  assert.equal(formatByName("Pauper Commander"), "paupercommander");
  assert.equal(formatByName("Canadian Highlander"), null);
});

import assert from "node:assert/strict";
import { test } from "node:test";
import type { Deck, Entry } from "../src/deck.ts";
import { describeIllegality, illegalCards, illegality } from "../src/formats.ts";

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

test("the reason names the format and, for restricted cards, the limit", () => {
  assert.equal(describeIllegality("banned", "commander"), "Banned in Commander");
  assert.equal(describeIllegality("not_legal", "paupercommander"), "Not legal in Pauper Commander");
  assert.equal(describeIllegality("restricted", "vintage"), "Restricted in Vintage: one copy at most, counting the sideboard");
});

import assert from "node:assert/strict";
import { test } from "node:test";
import type { Deck, Entry } from "../src/deck.ts";
import { illegalCards, illegality } from "../src/formats.ts";

const solRing: Entry = {
  id: "sol",
  name: "Sol Ring",
  legalities: { commander: "legal", vintage: "restricted", legacy: "banned", modern: "not_legal" },
  quantity: 1,
};

test("a card is illegal when the format bans it or never allowed it, and only then", () => {
  assert.equal(illegality(solRing, "legacy"), "banned");
  assert.equal(illegality(solRing, "modern"), "not_legal");
  assert.equal(illegality(solRing, "commander"), null);
  assert.equal(illegality(solRing, "vintage"), null); // restricted is still playable
});

test("nothing is illegal without a format or before legalities are fetched", () => {
  assert.equal(illegality(solRing, null), null);
  assert.equal(illegality({ id: "b", name: "Lightning Bolt" }, "legacy"), null);
  // A format Scryfall did not report for this card stays unmarked.
  assert.equal(illegality(solRing, "pauper"), null);
});

test("a deck's illegal cards come from both boards, judged by the deck's format", () => {
  const bolt: Entry = { id: "b", name: "Lightning Bolt", legalities: { legacy: "legal", modern: "legal" }, quantity: 4 };
  const negate: Entry = { id: "n", name: "Negate", legalities: { legacy: "legal", modern: "legal" }, quantity: 2 };
  const deck: Deck = { id: "d", name: "Burn", format: "legacy", cards: [bolt, solRing], sideboard: [negate, { ...solRing }] };
  assert.deepEqual(illegalCards(deck).map((c) => c.name), ["Sol Ring", "Sol Ring"]);
  assert.deepEqual(illegalCards({ ...deck, format: "commander" }), []);
  assert.deepEqual(illegalCards({ ...deck, format: null }), []);
});

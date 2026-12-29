import assert from "node:assert/strict";
import { test } from "node:test";
import type { Deck } from "../src/deck.ts";
import { formatDeckList, formatToBuyList, forFormat, parseDeckList } from "../src/decklist.ts";

const parse = (lines: string[]) => parseDeckList(lines.join("\n"));

test("reads quantities written as 4, 4x, +4, or not at all", () => {
  assert.deepEqual(parse(["4 Lightning Bolt", "2x Negate", "+3 Generous Gift", "Doran, the Siege Tower"]), [
    { board: "cards", quantity: 4, name: "Lightning Bolt" },
    { board: "cards", quantity: 2, name: "Negate" },
    { board: "cards", quantity: 3, name: "Generous Gift" },
    { board: "cards", quantity: 1, name: "Doran, the Siege Tower" },
  ]);
});

test("drops set codes, collector numbers, and foil marks but keeps names with numbers", () => {
  assert.deepEqual(parse(["1 Llanowar Elves (M19) 314 *F*", "1 +2 Mace", "3 Fire // Ice (MH2) 290"]), [
    { board: "cards", quantity: 1, name: "Llanowar Elves" },
    { board: "cards", quantity: 1, name: "+2 Mace" },
    { board: "cards", quantity: 3, name: "Fire // Ice" },
  ]);
});

test("Arena lists: headers pick the board, and the blank line before Sideboard changes nothing", () => {
  assert.deepEqual(parse(["Deck", "4 Lightning Bolt", "", "Sideboard:", "2 Negate"]), [
    { board: "cards", quantity: 4, name: "Lightning Bolt" },
    { board: "sideboard", quantity: 2, name: "Negate" },
  ]);
});

test("MTGO lists: the first blank line after a card starts the sideboard", () => {
  assert.deepEqual(parse(["", "4 Lightning Bolt", "", "2 Negate", "", "1 Duress"]), [
    { board: "cards", quantity: 4, name: "Lightning Bolt" },
    { board: "sideboard", quantity: 2, name: "Negate" },
    { board: "sideboard", quantity: 1, name: "Duress" },
  ]);
});

test("an SB: prefix sends one line to the sideboard, and blank lines then keep the main deck", () => {
  assert.deepEqual(parse(["4 Lightning Bolt", "SB: 2 Negate", "", "1 Duress"]), [
    { board: "cards", quantity: 4, name: "Lightning Bolt" },
    { board: "sideboard", quantity: 2, name: "Negate" },
    { board: "cards", quantity: 1, name: "Duress" },
  ]);
});

test("skips comments and the maybeboard, and Commander goes to the main deck", () => {
  assert.deepEqual(
    parse(["// Doran deck", "# by me", "Commander", "1 Doran, the Siege Tower", "Maybeboard", "1 Negate", "Sideboard", "1 Duress"]),
    [
      { board: "cards", quantity: 1, name: "Doran, the Siege Tower" },
      { board: "sideboard", quantity: 1, name: "Duress" },
    ],
  );
});

test("export writes a list that import reads back", () => {
  const card = (name: string, quantity: number) => ({ id: name, name, quantity });
  const deck: Deck = {
    id: "d",
    name: "Doran",
    cards: [card("Lightning Bolt", 4), card("Doran, the Siege Tower", 1)],
    sideboard: [card("Negate", 2)],
  };
  const list = formatDeckList(deck);
  assert.equal(list, "1 Doran, the Siege Tower\n4 Lightning Bolt\n\nSideboard\n2 Negate\n");
  assert.deepEqual(parseDeckList(list), [
    { board: "cards", quantity: 1, name: "Doran, the Siege Tower" },
    { board: "cards", quantity: 4, name: "Lightning Bolt" },
    { board: "sideboard", quantity: 2, name: "Negate" },
  ]);
});

test("export leaves out the sideboard section when it is empty or missing", () => {
  const deck: Deck = { id: "d", name: "Old", cards: [{ id: "b", name: "Lightning Bolt", quantity: 4 }] };
  assert.equal(formatDeckList(deck), "4 Lightning Bolt\n");
});

test("the to-buy list counts copies still needed across both boards, by name", () => {
  const deck: Deck = {
    id: "d1",
    name: "Doran",
    cards: [
      { id: "a", name: "Witherbloom Charm", quantity: 3, owned: 1 },
      { id: "b", name: "Blech, Loafing Pest", quantity: 2, owned: 2 },
      { id: "c", name: "Deathcap Glade", quantity: 1 },
    ],
    sideboard: [{ id: "a", name: "Witherbloom Charm", quantity: 2 }],
  };
  assert.equal(formatToBuyList(deck), "1 Deathcap Glade\n4 Witherbloom Charm\n");
  assert.equal(formatToBuyList({ ...deck, cards: [deck.cards[1]!], sideboard: [] }), "");
});

test("formats without a sideboard keep a list's set-apart cards, such as the commander, in the main deck", () => {
  const entries = parse(["1 Sol Ring", "1 Island", "", "1 Marchesa, the Black Rose"]);
  assert.equal(entries.at(-1)?.board, "sideboard");
  assert.deepEqual(
    forFormat(entries, "commander").map((e) => e.board),
    ["cards", "cards", "cards"],
  );
  assert.deepEqual(forFormat(entries, "modern"), entries);
  assert.deepEqual(forFormat(entries, null), entries);
});

import assert from "node:assert/strict";
import { test } from "node:test";
import type { Card, Entry } from "../src/deck.ts";
import { category, compareBy, manaCurve, matchesFilter } from "../src/popup/cards.ts";

const card = (name: string, details: Partial<Card> = {}): Card => ({ id: name, name, ...details });

test("cards with several types go under the first category in precedence order", () => {
  const categories = Object.fromEntries(
    [
      ["Dryad Arbor", "Land Creature — Forest Dryad"],
      ["Vault of Champions", "Land"],
      ["Darksteel Citadel", "Artifact Land"],
      ["Urza's Saga", "Enchantment Land — Urza's Saga"],
      ["Clue", "Token Artifact — Clue"],
      ["Myr Enforcer", "Artifact Creature — Myr"],
      ["Doran, the Siege Tower", "Legendary Creature — Treefolk Shaman"],
      ["Bitterblossom", "Kindred Enchantment — Faerie"],
      ["Jace, the Mind Sculptor", "Legendary Planeswalker — Jace"],
      ["Invasion of Zendikar", "Battle — Siege"],
      ["Fire // Ice", "Instant // Instant"],
      ["Delver of Secrets", "Creature — Human Wizard // Creature — Human Insect"],
      ["Bonecrusher Giant", "Creature — Giant // Instant — Adventure"],
      ["Brainstorm", "Instant"],
      ["Doomsday", "Sorcery"],
      ["Backup Plan", "Conspiracy"],
    ].map(([name, typeLine]) => [name, category(card(name!, { typeLine }))]),
  );
  assert.deepEqual(categories, {
    "Dryad Arbor": "Creatures",
    "Vault of Champions": "Lands",
    "Darksteel Citadel": "Lands",
    "Urza's Saga": "Lands",
    Clue: "Artifacts",
    "Myr Enforcer": "Creatures",
    "Doran, the Siege Tower": "Creatures",
    Bitterblossom: "Enchantments",
    "Jace, the Mind Sculptor": "Planeswalkers",
    "Invasion of Zendikar": "Battles",
    "Fire // Ice": "Instants",
    "Delver of Secrets": "Creatures",
    "Bonecrusher Giant": "Creatures",
    Brainstorm: "Instants",
    Doomsday: "Sorceries",
    "Backup Plan": "Other",
  });
});

test("cards without details are Unknown", () => {
  assert.equal(category(card("Lightning Bolt")), "Unknown");
});

const names = (cards: Card[]) => cards.map((c) => c.name);
const deck = [
  card("Overgrown Farmland", { manaValue: 0 }),
  card("Doran, Besieged by Time", { manaValue: 4 }),
  card("Lightning Bolt"), // no details yet
  card("Doran, the Siege Tower", { manaValue: 3 }),
  card("Abrade", { manaValue: 2 }),
  card("Isolated Chapel", { manaValue: 0 }),
];

test("mana value sorts numerically, with ties in name order and unknown values last", () => {
  assert.deepEqual(names(deck.toSorted(compareBy("manaValue", false))), [
    "Isolated Chapel",
    "Overgrown Farmland",
    "Abrade",
    "Doran, the Siege Tower",
    "Doran, Besieged by Time",
    "Lightning Bolt",
  ]);
});

test("descending mana value keeps ties in name order and unknown values last", () => {
  assert.deepEqual(names(deck.toSorted(compareBy("manaValue", true))), [
    "Doran, Besieged by Time",
    "Doran, the Siege Tower",
    "Abrade",
    "Isolated Chapel",
    "Overgrown Farmland",
    "Lightning Bolt",
  ]);
});

test("name sorts alphabetically in either direction", () => {
  const sorted = names(deck.toSorted(compareBy("name", false)));
  assert.deepEqual(sorted, [
    "Abrade",
    "Doran, Besieged by Time",
    "Doran, the Siege Tower",
    "Isolated Chapel",
    "Lightning Bolt",
    "Overgrown Farmland",
  ]);
  assert.deepEqual(names(deck.toSorted(compareBy("name", true))), sorted.toReversed());
});

test("the filter matches name or type line, ignoring case, accents, and surrounding spaces", () => {
  const seance = card("Séance", { typeLine: "Enchantment" });
  const doran = card("Doran, the Siege Tower", { typeLine: "Legendary Creature — Treefolk Shaman" });
  assert.ok(matchesFilter(seance, "seance"));
  assert.ok(matchesFilter(seance, "  SÉAN "));
  assert.ok(matchesFilter(doran, "treefolk"));
  assert.ok(!matchesFilter(doran, "enchantment"));
  assert.ok(!matchesFilter(card("Lightning Bolt"), "instant")); // no type line yet
  assert.ok(matchesFilter(card("Lightning Bolt"), "   "));
});

test("the mana curve counts copies of spells by mana value, with 7 and up together, and leaves out lands", () => {
  const entry = (name: string, typeLine: string | undefined, manaValue: number | undefined, quantity = 1): Entry => ({
    ...card(name, { typeLine, manaValue }),
    quantity,
  });
  const curve = manaCurve([
    entry("Lightning Bolt", "Instant", 1, 4),
    entry("Tarmogoyf", "Creature — Lhurgoyf", 2, 3),
    entry("Emrakul, the Aeons Torn", "Legendary Creature — Eldrazi", 15),
    entry("Ulamog's Crusher", "Creature — Eldrazi", 8),
    entry("Little Girl", "Creature — Human Child", 0.5),
    entry("Agadeem's Awakening", "Sorcery // Land", 3),
    entry("Dryad Arbor", "Land Creature — Forest Dryad", 0),
    entry("Forest", "Basic Land — Forest", 0, 10),
    entry("Not fetched yet", undefined, undefined, 2),
  ]);
  assert.deepEqual(curve.counts, [1, 4, 3, 1, 0, 0, 0, 2]);
  // (0.5 + 4×1 + 3×2 + 3 + 15 + 8) / 11 spells
  assert.equal(curve.average, 36.5 / 11);
  assert.deepEqual(manaCurve([entry("Forest", "Basic Land — Forest", 0)]), { counts: [0, 0, 0, 0, 0, 0, 0, 0], average: 0 });
});

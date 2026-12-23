import assert from "node:assert/strict";
import { test } from "node:test";
import type { Card } from "../src/deck.ts";
import { category, compareBy, matchesFilter } from "../src/popup/cards.ts";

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

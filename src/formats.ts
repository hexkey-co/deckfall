// The formats a deck can be built for, and which cards they do not allow.
// Legality comes from Scryfall, which reports it per card and format.

import { allCards, type Card, type Deck, type Entry } from "./deck.ts";

// Scryfall's format keys and their names. The format picker lists them in
// this order.
export const FORMATS: Record<string, string> = {
  commander: "Commander",
  standard: "Standard",
  pioneer: "Pioneer",
  modern: "Modern",
  legacy: "Legacy",
  vintage: "Vintage",
  pauper: "Pauper",
  timeless: "Timeless",
  historic: "Historic",
  alchemy: "Alchemy",
  brawl: "Brawl",
  standardbrawl: "Standard Brawl",
  oathbreaker: "Oathbreaker",
  paupercommander: "Pauper Commander",
  duel: "Duel Commander",
  predh: "PreDH",
  premodern: "Premodern",
  oldschool: "Old School",
  penny: "Penny Dreadful",
  gladiator: "Gladiator",
};

export function formatName(format: string): string {
  return FORMATS[format] ?? format;
}

// The key of a format named as other sites write it, such as "Commander" or
// "penny dreadful", or null for a format Deckfall does not know.
export function formatByName(name: string): string | null {
  const wanted = name.trim().toLowerCase();
  return Object.keys(FORMATS).find((key) => FORMATS[key]!.toLowerCase() === wanted) ?? null;
}

// Formats that allow one copy of each card; the rest allow four. These are
// Commander and its relatives, which also have no sideboard.
const SINGLETON = new Set(["commander", "brawl", "standardbrawl", "oathbreaker", "paupercommander", "duel", "predh", "gladiator"]);

// Whether a format plays with a sideboard. In those that do not, Deckfall's
// sideboard holds cards being considered, which are not part of the deck.
export const hasSideboard = (format: string) => !SINGLETON.has(format);

// How many copies of a card a format allows, or null for no limit. Basic lands and cards whose text says so, such as Relentless
// Rats, have no limit; others whose text names a number, such as Seven
// Dwarves, may have that many. Restricted cards are covered by illegality.
export function copyLimit(card: Card, format: string): number | null {
  const types = (card.typeLine ?? "").split(" // ")[0]!.split(" — ")[0]!.split(" ");
  if (types.includes("Basic") || card.deckLimit === "any") return null;
  if (typeof card.deckLimit === "number") return card.deckLimit;
  return SINGLETON.has(format) ? 1 : 4;
}

// Why the deck's format does not allow a card of the deck: "banned", or
// "not_legal" when the format never allowed it, "restricted" when the format
// allows one copy and the deck holds more, or "too_many" when the deck holds
// more copies than the format allows of any card.
export type Illegality = "banned" | "not_legal" | "restricted" | "too_many";

// Null when the card is allowed, when the deck has no format, and when the
// card's details have not been fetched yet. In formats without a sideboard,
// sideboard cards are only checked for being allowed at all.
export function illegality(deck: Deck, card: Entry): Illegality | null {
  const format = deck.format;
  if (!format || !card.legalities) return null;
  const legality = card.legalities[format];
  if (legality === "banned" || legality === "not_legal") return legality;
  if (!hasSideboard(format) && !deck.cards.includes(card)) return null;
  const held = copies(deck, card.name, format);
  if (legality === "restricted") return held > 1 ? "restricted" : null;
  // Without these, the card could be a basic land or name its own limit.
  if (card.typeLine == null || card.deckLimit === undefined) return null;
  const limit = copyLimit(card, format);
  return limit !== null && held > limit ? "too_many" : null;
}

// Copies of a card in a deck as its format counts them: main deck and
// sideboard together, or only the main deck in formats without a sideboard.
function copies(deck: Deck, name: string, format: string): number {
  return (hasSideboard(format) ? allCards(deck) : deck.cards)
    .filter((c) => c.name === name)
    .reduce((sum, c) => sum + c.quantity, 0);
}

const copiesText = (n: number) => (n === 1 ? "one copy" : `${n} copies`);

// Says why the deck's format does not allow a card, such as "Banned in
// Commander", or null when it does.
export function describeIllegality(deck: Deck, card: Entry): string | null {
  const problem = illegality(deck, card);
  if (!problem) return null;
  const format = deck.format!;
  const name = formatName(format);
  if (problem === "banned") return `Banned in ${name}`;
  if (problem === "not_legal") return `Not legal in ${name}`;
  const counting = hasSideboard(format) ? ", counting the sideboard" : "";
  if (problem === "restricted") return `Restricted in ${name}: one copy at most${counting}`;
  return `${name} allows ${copiesText(copyLimit(card, format)!)} at most${counting}`;
}

// The deck's cards, from both boards, that its format does not allow.
export function illegalCards(deck: Deck): Entry[] {
  return allCards(deck).filter((card) => illegality(deck, card));
}

// Whether a card is one of Commander's Game Changers in this deck. They are
// legal, but Commander's brackets limit how many a deck holds: none in
// brackets 1 and 2, three in bracket 3, six in bracket 4, any in bracket 5.
// Only Commander decks mark them.
export function isGameChanger(deck: Deck, card: Card): boolean {
  return deck.format === "commander" && card.gameChanger === true;
}

// The names of the Game Changers in a Commander deck's main deck. The
// sideboard is not part of a Commander deck, so its cards do not count.
export function gameChangers(deck: Deck): string[] {
  return deck.cards.filter((card) => isGameChanger(deck, card)).map((c) => c.name);
}

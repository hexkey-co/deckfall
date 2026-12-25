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

// Why the deck's format does not allow a card of the deck: "banned", or
// "not_legal" when the format never allowed it, or "restricted" when the
// format allows one copy and the deck holds more. Null when the card is
// allowed, when the deck has no format, and when the card's legalities have
// not been fetched yet.
export type Illegality = "banned" | "not_legal" | "restricted";

export function illegality(deck: Deck, card: Card): Illegality | null {
  const format = deck.format;
  if (!format || !card.legalities) return null;
  const legality = card.legalities[format];
  if (legality === "banned" || legality === "not_legal") return legality;
  if (legality === "restricted" && copies(deck, card.name) > 1) return "restricted";
  return null;
}

// Copies of a card in a deck, main deck and sideboard together, as formats
// count them.
function copies(deck: Deck, name: string): number {
  return allCards(deck)
    .filter((c) => c.name === name)
    .reduce((sum, c) => sum + c.quantity, 0);
}

// Says why a card is not allowed, such as "Banned in Commander".
export function describeIllegality(illegality: Illegality, format: string): string {
  const name = formatName(format);
  if (illegality === "banned") return `Banned in ${name}`;
  if (illegality === "restricted") return `Restricted in ${name}: one copy at most, counting the sideboard`;
  return `Not legal in ${name}`;
}

// The deck's cards, from both boards, that its format does not allow.
export function illegalCards(deck: Deck): Entry[] {
  return allCards(deck).filter((card) => illegality(deck, card));
}

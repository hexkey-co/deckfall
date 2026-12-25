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

// Why a card cannot be played in a format: "banned", or "not_legal" when the
// format never allowed it. Null when it can, when there is no format, and
// when the card's legalities have not been fetched yet. Restricted cards
// count as allowed here.
export function illegality(card: Card, format: string | null | undefined): "banned" | "not_legal" | null {
  if (!format || !card.legalities) return null;
  const legality = card.legalities[format];
  return legality === "banned" || legality === "not_legal" ? legality : null;
}

// The deck's cards, from both boards, that its format does not allow.
export function illegalCards(deck: Deck): Entry[] {
  return allCards(deck).filter((card) => illegality(card, deck.format));
}

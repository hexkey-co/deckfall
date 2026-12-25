// What a deck costs, from the prices Scryfall reports daily for three stores.
// Each card's price is its cheapest printing's at that store, so the estimate
// is what buying the deck could cost, not what the printings in it cost.

import type { Card, Entry } from "./deck.ts";

// A card's cheapest price at each store: TCGplayer in US dollars, Cardmarket
// in euros, and Cardhoarder in MTGO event tickets. Null when the store has no
// price for any printing, such as an MTGO price for a card never on MTGO.
export interface Prices {
  usd: number | null;
  eur: number | null;
  tix: number | null;
}

export type PriceSource = keyof Prices;

// The stores and the unit of their prices, in the order the price picker
// lists them.
export const PRICE_SOURCES: Record<PriceSource, { store: string; unit: string }> = {
  usd: { store: "TCGplayer", unit: "$" },
  eur: { store: "Cardmarket", unit: "€" },
  tix: { store: "Cardhoarder", unit: "tix" },
};

const currency = (code: string) =>
  new Intl.NumberFormat("en", { style: "currency", currency: code, minimumFractionDigits: 2 });
const FORMATS: Record<PriceSource, (amount: number) => string> = {
  usd: (amount) => currency("USD").format(amount),
  eur: (amount) => currency("EUR").format(amount),
  tix: (amount) => `${amount.toFixed(2)} tix`,
};

// "$1.23", "€1.23", or "1.23 tix".
export function formatPrice(amount: number, source: PriceSource): string {
  return FORMATS[source](amount);
}

// A card's price for one copy at a store, or null when there is none or its
// prices have not been fetched yet.
export function priceOf(card: Card, source: PriceSource): number | null {
  return card.prices?.[source] ?? null;
}

// What a list of entries costs at a store, counting every copy, and how many
// of its cards have no price there, which the total leaves out.
export function cost(entries: Entry[], source: PriceSource): { total: number; unpriced: number } {
  let total = 0;
  let unpriced = 0;
  for (const entry of entries) {
    const price = priceOf(entry, source);
    if (price === null) unpriced += 1;
    else total += price * entry.quantity;
  }
  return { total, unpriced };
}

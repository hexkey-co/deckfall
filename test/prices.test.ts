import assert from "node:assert/strict";
import { test } from "node:test";
import type { Entry } from "../src/deck.ts";
import { cost, formatPrice } from "../src/prices.ts";
import { priceIn, type ScryfallCard } from "../src/scryfall.ts";

const printing = (prices: ScryfallCard["prices"]): ScryfallCard => ({ id: "x", name: "X", scryfall_uri: "", prices });

test("a printing's price is its regular one, or its foil one when it has no regular price", () => {
  const foilOnly = printing({ usd: null, usd_foil: "7.50", eur: null, eur_foil: "6.00", tix: null });
  assert.equal(priceIn(foilOnly, "usd"), 7.5);
  assert.equal(priceIn(foilOnly, "eur"), 6);
  assert.equal(priceIn(foilOnly, "tix"), null);
  // A regular price wins over a cheaper foil one: it is what the card sells for.
  assert.equal(priceIn(printing({ usd: "9.00", usd_foil: "1.00" }), "usd"), 9);
  assert.equal(priceIn(printing(undefined), "usd"), null);
});

test("a list's cost counts every copy and leaves out cards without a price", () => {
  const entries: Entry[] = [
    { id: "1", name: "Forest", quantity: 20, prices: { usd: 0.05, eur: 0.02, tix: null } },
    { id: "2", name: "Smothering Tithe", quantity: 1, prices: { usd: 18.4, eur: 16.9, tix: 1.2 } },
    { id: "3", name: "Lightning Bolt", quantity: 4 }, // prices not fetched yet
  ];
  const usd = cost(entries, "usd");
  assert.equal(usd.unpriced, 1);
  assert.ok(Math.abs(usd.total - 19.4) < 1e-9);
  assert.deepEqual(cost(entries, "tix"), { total: 1.2, unpriced: 2 });
  assert.deepEqual(cost([], "eur"), { total: 0, unpriced: 0 });
});

test("prices read in each store's currency", () => {
  assert.equal(formatPrice(1234.5, "usd"), "$1,234.50");
  assert.equal(formatPrice(0.5, "eur"), "€0.50");
  assert.equal(formatPrice(3, "tix"), "3.00 tix");
});

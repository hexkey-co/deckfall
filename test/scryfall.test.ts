import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { findCards, type ScryfallCard } from "../src/scryfall.ts";

// A fake Scryfall holding a few cards, answering the requests findCards makes
// the way the real one does, and recording them.
const card = (name: string, oracle: string, faces?: string[]): ScryfallCard => ({
  id: `id-${oracle}`,
  name,
  scryfall_uri: `https://scryfall.com/card/${oracle}?utm=x`,
  type_line: "Instant",
  card_faces: faces?.map((n) => ({ name: n })),
});
const CARDS = [
  card("Lightning Bolt", "bolt"),
  card("Dusk // Dawn", "dusk", ["Dusk", "Dawn"]),
  card("Fire // Ice", "fire", ["Fire", "Ice"]),
];
// Like the real one, the collection matches names by face, and misses the
// full names of some two-faced cards.
const collectionFinds = (name: string) => CARDS.find((c) => c.name === name && !c.card_faces) ?? CARDS.find((c) => c.card_faces?.some((f) => f.name === name));

let requests: string[] = [];
const realFetch = globalThis.fetch;
function fakeScryfall(cards = CARDS) {
  requests = [];
  globalThis.fetch = (async (url: string, init?: RequestInit) => {
    const { pathname, searchParams } = new URL(url);
    requests.push(pathname);
    const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
    if (pathname === "/cards/collection") {
      const asked = JSON.parse(String(init!.body)).identifiers as { name: string }[];
      const found = asked.map((i) => collectionFinds(i.name)).filter((c) => c && cards.includes(c));
      return json({ data: found });
    }
    if (pathname === "/cards/named") {
      const found = cards.find((c) => c.name.toLowerCase() === searchParams.get("exact")!.toLowerCase());
      return found ? json(found) : json({ object: "error" }, 404);
    }
    throw new Error(`unexpected ${pathname}`);
  }) as typeof fetch;
}
afterEach(() => (globalThis.fetch = realFetch));

test("finds cards by full name, face, or any case in a few batched requests", async () => {
  fakeScryfall();
  const found = await findCards(["Lightning Bolt", "lightning bolt", "Dusk // Dawn", "Fire", "Notacardatallzz"]);
  assert.equal(found.get("Lightning Bolt")?.name, "Lightning Bolt");
  assert.equal(found.get("lightning bolt")?.name, "Lightning Bolt");
  // The collection misses "Dusk // Dawn", so it is asked for again as "Dusk".
  assert.equal(found.get("Dusk // Dawn")?.name, "Dusk // Dawn");
  assert.equal(found.get("Fire")?.name, "Fire // Ice");
  assert.equal(found.get("Notacardatallzz"), null);
  assert.equal(found.get("Lightning Bolt")?.uri, "https://scryfall.com/card/bolt");
  // One collection request, one for front faces, and one named lookup for
  // the unknown name.
  assert.deepEqual(requests, ["/cards/collection", "/cards/collection", "/cards/named"]);
});

test("names the collection misses are looked up one at a time", async () => {
  // A card the collection does not find by name, but the exact lookup does.
  const odd = card("Odd Card", "odd");
  fakeScryfall([...CARDS, odd]);
  const found = await findCards(["Odd Card"]);
  assert.equal(found.get("Odd Card")?.name, "Odd Card");
  assert.ok(requests.includes("/cards/named"));
});

test("an unreachable Scryfall throws", async () => {
  globalThis.fetch = (() => Promise.reject(new TypeError("offline"))) as typeof fetch;
  await assert.rejects(findCards(["Lightning Bolt"]));
});

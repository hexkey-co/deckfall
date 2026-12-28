import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { findCards, type ScryfallCard } from "../src/scryfall.ts";

// A fake Scryfall holding a few cards, answering the requests findCards makes
// the way the real one does, and recording them.
const card = (name: string, oracle: string, faces?: string[], usd?: string): ScryfallCard => ({
  id: `id-${oracle}`,
  oracle_id: oracle,
  name,
  scryfall_uri: `https://scryfall.com/card/${oracle}?utm=x`,
  type_line: "Instant",
  card_faces: faces?.map((n) => ({ name: n })),
  prices: { usd: usd ?? null, eur: null, tix: null },
});
const CARDS = [
  card("Lightning Bolt", "bolt", undefined, "0.62"),
  card("Dusk // Dawn", "dusk", ["Dusk", "Dawn"], "0.26"),
  card("Fire // Ice", "fire", ["Fire", "Ice"]),
];
// Like the real one, the collection matches names by face, and misses the
// full names of some two-faced cards.
const collectionFinds = (name: string) => CARDS.find((c) => c.name === name && !c.card_faces) ?? CARDS.find((c) => c.card_faces?.some((f) => f.name === name));

let requests: string[] = [];
let times: number[] = [];
const realFetch = globalThis.fetch;
function fakeScryfall(cards = CARDS) {
  requests = [];
  times = [];
  globalThis.fetch = (async (url: string, init?: RequestInit) => {
    const { pathname, searchParams } = new URL(url);
    requests.push(pathname);
    times.push(Date.now());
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
    if (pathname === "/cards/search") {
      const ids = [...searchParams.get("q")!.matchAll(/oracleid:(\w+)/g)].map((m) => m[1]);
      return json({ data: cards.filter((c) => ids.includes(c.oracle_id!)) });
    }
    throw new Error(`unexpected ${pathname}`);
  }) as typeof fetch;
}
afterEach(() => (globalThis.fetch = realFetch));

test("finds cards by full name, face, or any case in a few batched requests, with prices", async () => {
  fakeScryfall();
  const found = await findCards(["Lightning Bolt", "lightning bolt", "Dusk // Dawn", "Fire", "Notacardatallzz"]);
  assert.equal(found.get("Lightning Bolt")?.name, "Lightning Bolt");
  assert.equal(found.get("lightning bolt")?.name, "Lightning Bolt");
  // The collection misses "Dusk // Dawn", so it is asked for again as "Dusk".
  assert.equal(found.get("Dusk // Dawn")?.name, "Dusk // Dawn");
  assert.equal(found.get("Fire")?.name, "Fire // Ice");
  assert.equal(found.get("Notacardatallzz"), null);
  assert.deepEqual(found.get("Dusk // Dawn")?.prices, { usd: 0.26, eur: null, tix: null });
  assert.equal(found.get("Lightning Bolt")?.uri, "https://scryfall.com/card/bolt");
  // One collection request, one for front faces, one named lookup for the
  // unknown name, and one price search per store.
  assert.deepEqual(requests, [
    "/cards/collection",
    "/cards/collection",
    "/cards/named",
    "/cards/search",
    "/cards/search",
    "/cards/search",
  ]);
  // Scryfall blocks a browser that asks these endpoints more than twice a
  // second, so each request waits half a second after the one before.
  const gaps = times.slice(1).map((t, i) => t - times[i]!);
  assert.ok(gaps.every((gap) => gap >= 490), `gaps: ${gaps}`);
});

test("names the collection misses are looked up one at a time", async () => {
  // A card the collection does not find by name, but the exact lookup does.
  const odd = card("Odd Card", "odd");
  fakeScryfall([...CARDS, odd]);
  const found = await findCards(["Odd Card"]);
  assert.equal(found.get("Odd Card")?.name, "Odd Card");
  assert.ok(requests.includes("/cards/named"));
});

test("cards keep their details without prices when the price search fails, but an unreachable Scryfall throws", async () => {
  fakeScryfall();
  const fake = globalThis.fetch;
  globalThis.fetch = ((url: string, init?: RequestInit) =>
    url.includes("/cards/search") ? Promise.reject(new TypeError("offline")) : fake(url, init)) as typeof fetch;
  const found = await findCards(["Lightning Bolt"]);
  assert.equal(found.get("Lightning Bolt")?.typeLine, "Instant");
  assert.equal(found.get("Lightning Bolt")?.prices, undefined);

  globalThis.fetch = (() => Promise.reject(new TypeError("offline"))) as typeof fetch;
  await assert.rejects(findCards(["Lightning Bolt"]));
});

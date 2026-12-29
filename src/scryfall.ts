// Scryfall's API and image servers: card details, lookups by name, and the
// URLs of card images and mana symbols.

import type { Card, CardDetails, Entry, Legality } from "./deck.ts";
import type { ListEntry } from "./decklist.ts";
import { PRICE_SOURCES, type PriceSource, type Prices } from "./prices.ts";

const API = "https://api.scryfall.com";

// The parts of Scryfall's card object Deckfall reads.
export interface ScryfallCard {
  id: string;
  oracle_id?: string; // the same for every printing of a card
  name: string;
  scryfall_uri: string;
  mana_cost?: string;
  cmc?: number;
  type_line?: string;
  oracle_text?: string;
  game_changer?: boolean;
  legalities?: Record<string, Legality>;
  prices?: Partial<Record<"usd" | "usd_foil" | "usd_etched" | "eur" | "eur_foil" | "tix", string | null>>;
  image_uris?: { normal: string };
  card_faces?: {
    name?: string;
    oracle_id?: string;
    mana_cost?: string;
    cmc?: number;
    type_line?: string;
    oracle_text?: string;
    image_uris?: { normal: string };
  }[];
}

const NUMBERS: Record<string, number> = { two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10 };

// What a card's rules text says about its copies in a deck: "A deck can have
// any number of cards named Relentless Rats." gives "any", and "A deck can
// have up to seven cards named Seven Dwarves." gives 7. Null when the text
// says neither.
export function parseDeckLimit(oracleText: string): number | "any" | null {
  if (/A deck can have any number of cards named/i.test(oracleText)) return "any";
  const upTo = oracleText.match(/A deck can have up to (\w+) cards named/i)?.[1]?.toLowerCase();
  return upTo ? (NUMBERS[upTo] ?? Number(upTo)) || null : null;
}

// The details Deckfall keeps from a Scryfall card object. Transform cards
// keep their cost on the faces; the back face has none.
export function details(data: ScryfallCard): CardDetails {
  return {
    manaCost: data.mana_cost ?? data.card_faces?.[0]?.mana_cost ?? "",
    manaValue: data.cmc ?? data.card_faces?.[0]?.cmc ?? null,
    typeLine: data.type_line ?? data.card_faces?.[0]?.type_line ?? null,
    legalities: data.legalities ?? {},
    deckLimit: parseDeckLimit(data.oracle_text ?? data.card_faces?.map((f) => f.oracle_text ?? "").join("\n") ?? ""),
    gameChanger: data.game_changer ?? false,
  };
}

// Scryfall answers 429 and blocks the browser for 30 seconds or more when
// asked too often: search, named lookups, and the collection at most twice a
// second, and everything else ten times a second. Every request waits its
// turn here, so the page's requests stay within both limits.
const SLOW_ENDPOINT = /^\/cards\/(search|named|collection)\b/;
let nextRequest = 0;
async function api(path: string, init?: RequestInit): Promise<Response> {
  const now = Date.now();
  const wait = nextRequest - now;
  nextRequest = Math.max(nextRequest, now) + (SLOW_ENDPOINT.test(path) ? 500 : 100);
  if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait));
  return fetch(`${API}${path}`, init);
}

const COLLECTION_SIZE = 75; // the most cards /cards/collection takes per request
// The most cards one price search names: Scryfall reads about 1,000
// characters of a query, and each card takes 49.
const SEARCH_SIZE = 20;

const chunks = <T>(items: T[], size: number) =>
  Array.from({ length: Math.ceil(items.length / size) }, (_, i) => items.slice(i * size, (i + 1) * size));

// Asks /cards/collection for cards by Scryfall id or by name, 75 at a time.
// Throws when Scryfall cannot be reached or answers with an error.
async function collection(identifiers: ({ id: string } | { name: string })[]): Promise<ScryfallCard[]> {
  const cards: ScryfallCard[] = [];
  for (const chunk of chunks(identifiers, COLLECTION_SIZE)) {
    const response = await api("/cards/collection", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ identifiers: chunk }),
    });
    if (!response.ok) throw new Error(`Scryfall answered ${response.status}`);
    cards.push(...((await response.json()) as { data: ScryfallCard[] }).data);
  }
  return cards;
}

const oracleId = (data: ScryfallCard) => data.oracle_id ?? data.card_faces?.[0]?.oracle_id;

// A printing's price at a store: its regular price, or its foil one when it
// was printed only in foil.
export function priceIn(data: ScryfallCard, source: PriceSource): number | null {
  const p = data.prices ?? {};
  const price = { usd: p.usd ?? p.usd_foil ?? p.usd_etched, eur: p.eur ?? p.eur_foil, tix: p.tix }[source];
  return price == null ? null : Number(price);
}

// The cheapest printing's price at each store for every card named by oracle
// id, as a Map from oracle id. Scryfall's prefer:usd-low (and eur, tix)
// picks each card's cheapest printing, so each store takes one search per 20
// cards. The three stores' searches run together, spaced to Scryfall's limit of
// two searches a second (see api). Throws when Scryfall cannot be reached.
async function fetchPrices(oracleIds: string[]): Promise<Map<string, Prices>> {
  const prices = new Map<string, Prices>(oracleIds.map((id) => [id, { usd: null, eur: null, tix: null }]));
  const search = async (ids: string, source: PriceSource) => {
    const query = new URLSearchParams({ q: `(${ids}) prefer:${source}-low`, unique: "cards" });
    const response = await api(`/cards/search?${query}`);
    if (response.status === 404) return; // none of these cards
    if (!response.ok) throw new Error(`Scryfall answered ${response.status}`);
    for (const data of ((await response.json()) as { data: ScryfallCard[] }).data) {
      const entry = prices.get(oracleId(data) ?? "");
      if (entry) entry[source] = priceIn(data, source);
    }
  };
  for (const chunk of chunks(oracleIds, SEARCH_SIZE)) {
    const ids = chunk.map((id) => `oracleid:${id}`).join(" or ");
    await Promise.all((Object.keys(PRICE_SOURCES) as PriceSource[]).map((source) => search(ids, source)));
  }
  return prices;
}

// The cheapest prices of Scryfall card objects, as a Map from Scryfall id,
// empty when they could not be fetched; they are fetched again later.
export async function pricesOf(cards: ScryfallCard[]): Promise<Map<string, { prices: Prices }>> {
  try {
    const prices = await fetchPrices([...new Set(cards.map(oracleId).filter((id) => id !== undefined))]);
    return new Map(
      cards.flatMap((data) => {
        const found = prices.get(oracleId(data) ?? "");
        return found ? [[data.id, { prices: found }]] : [];
      }),
    );
  } catch {
    return new Map();
  }
}

// The details of Scryfall card objects, as a Map from Scryfall id, with
// prices when they could be fetched.
async function detailsOf(cards: ScryfallCard[]): Promise<Map<string, CardDetails>> {
  const prices = await pricesOf(cards);
  return new Map(cards.map((data) => [data.id, { ...details(data), ...prices.get(data.id) }]));
}

// One printing by Scryfall id, from /cards/:id, which Scryfall answers within
// its faster limit. Null when Scryfall cannot be reached or has no such card.
export async function fetchCard(id: string): Promise<ScryfallCard | null> {
  try {
    const response = await api(`/cards/${encodeURIComponent(id)}`);
    return response.ok ? ((await response.json()) as ScryfallCard) : null;
  } catch {
    return null;
  }
}

// Card details as a Map from Scryfall id to details, missing the cards
// Scryfall could not find, or all of them when it cannot be reached.
export async function fetchDetails(scryfallIds: string[]): Promise<Map<string, CardDetails>> {
  try {
    return await detailsOf(await collection(scryfallIds.map((id) => ({ id }))));
  } catch {
    return new Map();
  }
}

// The names a card can be looked up by, in lower case: its full name and
// each face's, so "Fire" and "Fire // Ice" both find Fire // Ice.
export function namesOf(data: ScryfallCard): string[] {
  return [data.name, ...(data.card_faces ?? []).map((f) => f.name ?? "")].filter(Boolean).map((n) => n.toLowerCase());
}

// Looks cards up by name as deck lists write them: the full name or either
// face of a two-faced card, in any case. Returns a Map from each name to a
// deck entry without a quantity, or to null when Scryfall has no such card.
// The entries lack prices, whose searches take longer than the lookups; the
// background script fetches them once the cards are saved. Throws when
// Scryfall cannot be reached.
//
// /cards/collection looks up 75 names at a time but misses some full names of
// two-faced cards, such as "Dusk // Dawn", so those are asked for again by
// front face, and names it still misses one at a time.
export async function findCards(names: string[]): Promise<Map<string, Card | null>> {
  const byName = new Map<string, ScryfallCard>();
  const add = (cards: ScryfallCard[]) => cards.forEach((c) => namesOf(c).forEach((n) => byName.set(n, c)));
  const missing = () => [...new Set(names)].filter((n) => !byName.has(n.toLowerCase()));

  add(await collection([...new Set(names)].map((name) => ({ name }))));
  const frontFaces = missing().filter((n) => n.includes(" // "));
  if (frontFaces.length) add(await collection(frontFaces.map((n) => ({ name: n.split(" // ")[0]! }))));
  for (const name of missing()) {
    const response = await api(`/cards/named?exact=${encodeURIComponent(name)}`);
    if (response.status === 404) continue;
    if (!response.ok) throw new Error(`Scryfall answered ${response.status}`);
    const data = (await response.json()) as ScryfallCard;
    byName.set(name.toLowerCase(), data);
  }

  return new Map(
    names.map((name) => {
      const data = byName.get(name.toLowerCase());
      if (!data) return [name, null];
      return [
        name,
        {
          id: data.id,
          name: data.name,
          image: (data.image_uris ?? data.card_faces?.[0]?.image_uris)?.normal ?? null,
          uri: data.scryfall_uri.split("?")[0],
          ...details(data),
        },
      ];
    }),
  );
}

// The image of a card's front face. The image server names files by card id,
// so no API request is needed. Null for an id that is not Scryfall's.
export function imageUrl(id: string): string | null {
  return /^[0-9a-f-]{36}$/.test(id) ? `https://cards.scryfall.io/normal/front/${id[0]}/${id[1]}/${id}.jpg` : null;
}

// The image of a mana symbol written as in a mana cost, such as "{W/U}".
export function symbolUrl(symbol: string): string {
  return `https://svgs.scryfall.io/card-symbols/${symbol.slice(1, -1).replaceAll("/", "")}.svg`;
}

// Looks up a deck list's cards on Scryfall and merges them into a deck's two
// boards by Scryfall's name, so "Delver of Secrets" and its full two-faced
// name become one entry. Names Scryfall does not know come back in notFound.
// Throws when Scryfall cannot be reached.
export async function lookUpList(entries: ListEntry[]): Promise<{ cards: Entry[]; sideboard: Entry[]; notFound: string[] }> {
  const boards = { cards: new Map<string, Entry>(), sideboard: new Map<string, Entry>() };
  const notFound: string[] = [];
  const found = await findCards(entries.map((e) => e.name));
  for (const entry of entries) {
    const card = found.get(entry.name);
    const merged = boards[entry.board];
    if (!card) notFound.push(entry.name);
    else {
      const existing = merged.get(card.name);
      if (existing) existing.quantity += entry.quantity;
      else merged.set(card.name, { ...card, quantity: entry.quantity });
    }
  }
  return { cards: [...boards.cards.values()], sideboard: [...boards.sideboard.values()], notFound };
}

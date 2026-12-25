// Scryfall's API and image servers: card details, lookups by name, and the
// URLs of card images and mana symbols.

import type { Card, CardDetails, Legality } from "./deck.ts";

const API = "https://api.scryfall.com";

// The parts of Scryfall's card object Deckfall reads.
export interface ScryfallCard {
  id: string;
  name: string;
  scryfall_uri: string;
  mana_cost?: string;
  cmc?: number;
  type_line?: string;
  oracle_text?: string;
  game_changer?: boolean;
  legalities?: Record<string, Legality>;
  image_uris?: { normal: string };
  card_faces?: {
    name?: string;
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
function details(data: ScryfallCard): CardDetails {
  return {
    manaCost: data.mana_cost ?? data.card_faces?.[0]?.mana_cost ?? "",
    manaValue: data.cmc ?? data.card_faces?.[0]?.cmc ?? null,
    typeLine: data.type_line ?? data.card_faces?.[0]?.type_line ?? null,
    legalities: data.legalities ?? {},
    deckLimit: parseDeckLimit(data.oracle_text ?? data.card_faces?.map((f) => f.oracle_text ?? "").join("\n") ?? ""),
    gameChanger: data.game_changer ?? false,
  };
}

// Scryfall asks for 50 to 100 ms between requests.
const pause = () => new Promise((resolve) => setTimeout(resolve, 100));

const COLLECTION_SIZE = 75; // the most cards /cards/collection takes per request

const chunks = <T>(items: T[], size: number) =>
  Array.from({ length: Math.ceil(items.length / size) }, (_, i) => items.slice(i * size, (i + 1) * size));

// Asks /cards/collection for cards by Scryfall id or by name, 75 at a time.
// Throws when Scryfall cannot be reached or answers with an error.
async function collection(identifiers: ({ id: string } | { name: string })[]): Promise<ScryfallCard[]> {
  const cards: ScryfallCard[] = [];
  for (const chunk of chunks(identifiers, COLLECTION_SIZE)) {
    await pause();
    const response = await fetch(`${API}/cards/collection`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ identifiers: chunk }),
    });
    if (!response.ok) throw new Error(`Scryfall answered ${response.status}`);
    cards.push(...((await response.json()) as { data: ScryfallCard[] }).data);
  }
  return cards;
}

// Card details as a Map from Scryfall id to details, missing the cards
// Scryfall could not find, or all of them when it cannot be reached.
export async function fetchDetails(scryfallIds: string[]): Promise<Map<string, CardDetails>> {
  try {
    const cards = await collection(scryfallIds.map((id) => ({ id })));
    return new Map(cards.map((data) => [data.id, details(data)]));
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
// Throws when Scryfall cannot be reached.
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
    await pause();
    const response = await fetch(`${API}/cards/named?exact=${encodeURIComponent(name)}`);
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

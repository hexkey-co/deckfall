// Scryfall's API and image servers: card details, lookups by name, and the
// URLs of card images and mana symbols.

import type { Card, CardDetails, Legality } from "./deck.ts";

const API = "https://api.scryfall.com";
const BATCH_SIZE = 75; // the most cards /cards/collection takes per request

// The parts of Scryfall's card object Deckfall reads.
interface ScryfallCard {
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

// Card details as a Map from Scryfall id to details, missing the cards
// Scryfall could not find or when it cannot be reached.
export async function fetchDetails(scryfallIds: string[]): Promise<Map<string, CardDetails>> {
  const found = new Map<string, CardDetails>();
  for (let i = 0; i < scryfallIds.length; i += BATCH_SIZE) {
    try {
      const response = await fetch(`${API}/cards/collection`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ identifiers: scryfallIds.slice(i, i + BATCH_SIZE).map((id) => ({ id })) }),
      });
      if (!response.ok) continue;
      for (const data of ((await response.json()) as { data: ScryfallCard[] }).data) found.set(data.id, details(data));
    } catch {
      // Leave this batch's cards without details.
    }
  }
  return found;
}

// Looks a card up by name as deck lists write it: the full name or either
// face of a two-faced card, in any case. Returns a deck entry without a
// quantity, or null when Scryfall has no such card; throws when Scryfall
// cannot be reached. The batch endpoint is not used here because it matches
// names by face, so "Lightning Bolt" can return another card.
export async function findCard(name: string): Promise<Card | null> {
  const response = await fetch(`${API}/cards/named?exact=${encodeURIComponent(name)}`);
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(`Scryfall answered ${response.status}`);
  const data = (await response.json()) as ScryfallCard;
  return {
    id: data.id,
    name: data.name,
    image: (data.image_uris ?? data.card_faces?.[0]?.image_uris)?.normal ?? null,
    uri: data.scryfall_uri.split("?")[0],
    ...details(data),
  };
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

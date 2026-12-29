// Deck lists as text, the format Arena, MTGO, Moxfield, and Archidekt use:
// "4 Lightning Bolt" lines with a separate sideboard.

import { allCards, type Board, type Deck, type Entry, ownedCopies } from "./deck.ts";
import { hasSideboard } from "./formats.ts";

// A card line read from a deck list.
export interface ListEntry {
  board: Board;
  quantity: number;
  name: string;
}

const byName = (a: Entry, b: Entry) => a.name.localeCompare(b.name);

// Writes a deck as "4 Lightning Bolt" lines, followed by a blank line, a
// "Sideboard" header, and the sideboard when it has one.
export function formatDeckList(deck: Deck): string {
  const lines = (cards: Entry[]) => cards.toSorted(byName).map((c) => `${c.quantity} ${c.name}`);
  const sideboard = deck.sideboard ?? [];
  const list = [...lines(deck.cards), ...(sideboard.length ? ["", "Sideboard", ...lines(sideboard)] : [])];
  return list.join("\n") + "\n";
}

// The copies the player still has to buy, as "2 Pensive Professor" lines,
// counting both boards together; empty when they have every card.
export function formatToBuyList(deck: Deck): string {
  const needed = new Map<string, number>();
  for (const entry of allCards(deck)) {
    const need = entry.quantity - ownedCopies(entry);
    if (need > 0) needed.set(entry.name, (needed.get(entry.name) ?? 0) + need);
  }
  return [...needed]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([name, n]) => `${n} ${name}\n`)
    .join("");
}

// A list's entries as a deck of the format holds them: formats without a
// sideboard, such as Commander, play every card, so lists that set the
// commander apart after a blank line keep it in the main deck.
export function forFormat(entries: ListEntry[], format: string | null): ListEntry[] {
  return format && !hasSideboard(format) ? entries.map((e) => ({ ...e, board: "cards" })) : entries;
}

// Section headers and the board their cards go to; null skips the section.
const SECTIONS: [RegExp, Board | null][] = [
  [/^(deck|main(deck|board)?|commander|companion)$/i, "cards"],
  [/^(sideboard|sb)$/i, "sideboard"],
  [/^maybe(board)?$/i, null],
];

// Reads "4 Lightning Bolt", "4x Lightning Bolt", "+4 Lightning Bolt" (as
// lists of changes write additions), or "Lightning Bolt", ignoring
// a trailing set and collector number such as "(2XM) 117" and foil marks such
// as "*F*", and skipping comments. Returns { board, quantity, name } entries.
// Cards go to the sideboard after a "Sideboard" header or with an "SB:"
// prefix. A list with neither, as MTGO writes, starts its sideboard after the
// first blank line that follows a card.
export function parseDeckList(text: string): ListEntry[] {
  const lines = text.split("\n").map((l) => l.trim());
  const header = (line: string) => SECTIONS.find(([pattern]) => pattern.test(line.replace(/:$/, "").trim()));
  const marksSideboard = lines.some((line) => header(line) || /^SB:/i.test(line));
  const entries: ListEntry[] = [];
  let board: Board | null = "cards";
  for (let line of lines) {
    if (!line) {
      if (!marksSideboard && entries.length) board = "sideboard";
      continue;
    }
    if (line.startsWith("//") || line.startsWith("#")) continue;
    const section = header(line);
    if (section) {
      board = section[1];
      continue;
    }
    if (board === null) continue;
    let lineBoard = board;
    if (/^SB:\s*/i.test(line)) {
      lineBoard = "sideboard";
      line = line.replace(/^SB:\s*/i, "");
    }
    const match = line.match(/^(?:\+?(\d+)\s*x?\s+)?(.+?)(?:\s+\([A-Za-z0-9]+\)(?:\s+\S+)?)?(?:\s+\*[A-Za-z]+\*)?$/);
    if (match) entries.push({ board: lineBoard, quantity: Number(match[1] ?? 1), name: match[2] });
  }
  return entries;
}

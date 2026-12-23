// How the deck view groups, orders, filters, and counts cards. Nothing here
// touches the page.

// "1 card", "2 cards".
export const cardCount = (n) => `${n} card${n === 1 ? "" : "s"}`;

// Categories in display order. A card with several types goes under the first
// of these that it has, in TYPE_PRECEDENCE order, so an Artifact Creature is a
// creature and an Artifact Land is a land. Two-faced cards use the front face.
export const CATEGORIES = [
  "Creatures",
  "Planeswalkers",
  "Battles",
  "Artifacts",
  "Enchantments",
  "Instants",
  "Sorceries",
  "Lands",
  "Other",
  "Unknown",
];
const TYPE_PRECEDENCE = [
  ["Creature", "Creatures"],
  ["Planeswalker", "Planeswalkers"],
  ["Battle", "Battles"],
  ["Land", "Lands"],
  ["Artifact", "Artifacts"],
  ["Enchantment", "Enchantments"],
  ["Instant", "Instants"],
  ["Sorcery", "Sorceries"],
];

export function category(card) {
  if (card.typeLine == null) return "Unknown"; // Details not fetched yet.
  // Supertypes and types come before the "—" that starts the subtypes.
  const types = card.typeLine.split(" // ")[0].split(" — ")[0].split(" ");
  return TYPE_PRECEDENCE.find(([type]) => types.includes(type))?.[1] ?? "Other";
}

const byName = (a, b) => a.name.localeCompare(b.name);

// A comparator for cards by "name" or "manaValue", in either direction.
export function compareBy(field, descending) {
  const direction = descending ? -1 : 1;
  return (a, b) => {
    if (field === "name") return direction * byName(a, b);
    // Cards without a known mana value go last in either direction, and cards
    // with equal values stay in name order.
    if ((a.manaValue == null) !== (b.manaValue == null)) return a.manaValue == null ? 1 : -1;
    return direction * ((a.manaValue ?? 0) - (b.manaValue ?? 0)) || byName(a, b);
  };
}

// Case- and accent-insensitive, so "seance" finds "Séance".
const fold = (text) => text.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();

// Whether a card's name or type line contains the filter text; any card
// matches an empty filter.
export function matchesFilter(card, filterText) {
  const query = fold(filterText.trim());
  return !query || fold(card.name).includes(query) || fold(card.typeLine ?? "").includes(query);
}

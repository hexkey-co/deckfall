// The mana curve under the card list: a column per mana value, as tall as the
// main deck's spells at that value.

import type { Deck } from "../deck.ts";
import { cardCount, CURVE_TOP, manaCurve } from "./cards.ts";
import { byId } from "./dom.ts";

const section = byId("curve");
const bars = byId("curve-bars");
const average = byId("curve-average");
const BAR_HEIGHT = 56; // the tallest column's bar, in pixels

export function renderCurve(deck: Deck | null) {
  const curve = manaCurve(deck?.cards ?? []);
  const highest = Math.max(...curve.counts);
  section.hidden = highest === 0;
  if (highest === 0) return;

  average.textContent = `avg ${curve.average.toFixed(2)}`;
  average.title = "Average mana value of the main deck's spells";
  bars.replaceChildren(
    ...curve.counts.map((count, value) => {
      const label = value === CURVE_TOP ? `${CURVE_TOP}+` : String(value);
      const column = document.createElement("div");
      column.className = "curve-column";
      column.title = `${cardCount(count)} at mana value ${label}`;
      const number = document.createElement("span");
      number.textContent = count ? String(count) : "";
      const bar = document.createElement("div");
      bar.className = "curve-bar";
      bar.style.height = `${(count / highest) * BAR_HEIGHT}px`;
      const name = document.createElement("span");
      name.className = "curve-label";
      name.textContent = label;
      column.append(number, bar, name);
      return column;
    }),
  );
}

// The card image that shows beside the pointer while it rests on a card name.
//
// Resting on a card's name for SHOW_DELAY shows its image, front face for
// two-faced cards, so moving across the list does not flash previews.
// Resting on the row for PRELOAD_DELAY first loads the image, so it is ready
// by the time the preview shows; passing over rows loads nothing.

import type { Card } from "../deck.js";
import { imageUrl } from "../scryfall.js";
import { byId } from "./dom.js";

const PRELOAD_DELAY = 100; // milliseconds
const SHOW_DELAY = 500; // milliseconds

const preview = byId<HTMLImageElement>("preview");
let showTimer: ReturnType<typeof setTimeout> | undefined;
let pointer: MouseEvent; // the latest pointer event over the hovered name
const preloaded = new Set<string>();

function preload(card: Card) {
  const url = imageUrl(card.id);
  if (!url || preloaded.has(url)) return;
  preloaded.add(url);
  new Image().src = url;
}

function schedulePreview(card: Card, event: MouseEvent) {
  const url = imageUrl(card.id);
  if (!url) return;
  pointer = event;
  showTimer = setTimeout(() => {
    preview.src = url;
    preview.alt = card.name;
    preview.hidden = false;
    placePreview(pointer);
  }, SHOW_DELAY);
}

function followPointer(event: MouseEvent) {
  pointer = event;
  if (!preview.hidden) placePreview(event);
}

// Puts the image beside the pointer, on whichever side has more room, and
// keeps it inside the window, shrinking it in a short popup.
function placePreview(event: MouseEvent) {
  const margin = 8;
  const height = Math.min(320, innerHeight - 2 * margin);
  const width = Math.round(height * (488 / 680));
  preview.style.height = `${height}px`;
  preview.style.width = `${width}px`;
  const left = event.clientX > innerWidth / 2 ? event.clientX - width - 16 : event.clientX + 16;
  preview.style.left = `${Math.max(margin, Math.min(left, innerWidth - width - margin))}px`;
  preview.style.top = `${Math.max(margin, Math.min(event.clientY - height / 2, innerHeight - height - margin))}px`;
}

// Hides the preview, shown or pending.
export function hidePreview() {
  clearTimeout(showTimer);
  preview.hidden = true;
  preview.removeAttribute("src");
}

// A broken image, such as for a card Scryfall no longer has, shows nothing.
preview.addEventListener("error", hidePreview);

// Shows the card's image while the pointer rests on name, and loads it early
// while the pointer rests on row.
export function attachPreview(row: HTMLElement, name: HTMLElement, card: Card) {
  name.addEventListener("mouseenter", (event) => schedulePreview(card, event));
  name.addEventListener("mousemove", followPointer);
  name.addEventListener("mouseleave", hidePreview);

  let preloadTimer: ReturnType<typeof setTimeout> | undefined;
  row.addEventListener("mouseenter", () => (preloadTimer = setTimeout(() => preload(card), PRELOAD_DELAY)));
  row.addEventListener("mouseleave", () => clearTimeout(preloadTimer));
}

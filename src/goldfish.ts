// Adds an "Add to Deckfall" button after the Download button on MTGGoldfish
// deck pages. One click imports the deck into Deckfall as a new deck, named
// and formatted as the page says.
//
// Archetype pages hold the list for their "Edit Copy" button in hidden
// fields: the cards as "4 Card" lines with a "sideboard" line, the format,
// such as "modern", and for Commander decks the commander and any partner,
// which the list may leave out. Pages without them give the list through the
// Download link, which sets the sideboard, or a commander, apart after a
// blank line.
//
// The site moves between pages without loading them (Turbo), so the script
// runs on all of it and adds the buttons whenever a deck toolbar appears.

import type { ImportRequest, ImportResult } from "./background.ts";
import { formatByName, FORMATS } from "./formats.ts";
import { parseDeckList } from "./decklist.ts";

// Firefox runs a content script's fetch as the extension, without the page's
// cookies, which MTGGoldfish's bot check wants; content.fetch asks as the
// page does. Chrome's fetch already does.
const content = (globalThis as { content?: { fetch: typeof fetch } }).content;
const pageFetch: typeof fetch = content ? content.fetch.bind(content) : fetch;

const field = (id: string) => document.querySelector<HTMLInputElement>(`#${id}`)?.value.trim() ?? "";

// The deck's name: the page heading's own text, without the player's name.
function deckName() {
  const heading = document.querySelector("h1.title") ?? document.querySelector("h1");
  const own = [...(heading?.childNodes ?? [])].find((n) => n.nodeType === Node.TEXT_NODE && n.textContent?.trim());
  return own?.textContent?.trim() || "MTGGoldfish deck";
}

// Scryfall's key for the deck's format, from the hidden field or the page's
// "Format: Modern" line, or null for a format Deckfall does not know.
function deckFormat() {
  const key = field("deck_input_format");
  if (key in FORMATS) return key;
  const line = document.body.innerText.match(/Format:\s*([^\n]+)/);
  return line ? formatByName(line[1]!) : null;
}

// The deck's list: from the hidden fields, with the commander and partner on
// top when the list does not name them, or else from the download.
async function deckList(download: HTMLAnchorElement) {
  const list = field("deck_input_deck");
  if (!list) {
    const response = await pageFetch(new URL(download.getAttribute("href")!, location.href).pathname);
    if (!response.ok) throw new Error(`MTGGoldfish answered ${response.status}`);
    return response.text();
  }
  const named = new Set(parseDeckList(list).map((e) => e.name.toLowerCase()));
  const leaders = [field("deck_input_commander"), field("deck_input_commander_alt")].filter(
    (name) => name && !named.has(name.toLowerCase()),
  );
  return [...leaders.map((name) => `1 ${name}`), list].join("\n");
}

function describe(result: ImportResult, name: string) {
  if ("error" in result) return result.error;
  const sideboard = result.sideboard ? ` and ${result.sideboard} in the sideboard` : "";
  const missing = result.notFound.length ? ` Could not find: ${result.notFound.join(", ")}.` : "";
  return `Added "${name}" to Deckfall: ${result.cards} cards${sideboard}.${missing}`;
}

// The Download buttons decorated and the elements added, in this page's
// life. Turbo's copies of earlier pages hold clones of both, without their
// click handlers, so decorate replaces them.
const decorated = new WeakSet<Element>();
const added = new WeakSet<Element>();

function addButton(download: HTMLAnchorElement) {
  const button = document.createElement("button");
  button.type = "button";
  // Styled as the toolbar's other buttons, with the page's own plus icon.
  button.className = "btn btn-secondary deck-tools-btn deckfall-import";
  button.title = "Import this deck into Deckfall as a new deck";
  const icon = document.createElement("div");
  icon.className = "tool-btn-icon";
  icon.innerHTML = "<span class='fa fa-plus'></span>";
  const label = document.createElement("span");
  label.textContent = "Add to Deckfall";
  button.append(icon, label);
  // What the import did, since the deck view is closed.
  const status = document.createElement("div");
  status.className = "deckfall-import-status";
  status.setAttribute("role", "status");
  status.style.cssText = "font-size: 12px; color: #666;";

  button.addEventListener("click", async () => {
    button.disabled = true;
    label.textContent = "Adding…";
    const name = deckName();
    let result: ImportResult;
    let list: string | null = null;
    try {
      list = await deckList(download);
      const request: ImportRequest = { type: "import", name, format: deckFormat(), list };
      result = await chrome.runtime.sendMessage(request);
    } catch {
      result = {
        error: list === null ? "Could not read this deck from MTGGoldfish." : "Could not reach Deckfall. Reload the page and try again.",
      };
    }
    const failed = "error" in result;
    label.textContent = failed ? "Add to Deckfall" : "Added to Deckfall";
    // A failed import can be tried again; a finished one is done.
    button.disabled = !failed;
    status.textContent = describe(result, name);
    status.style.color = failed ? "#b42318" : "#666";
  });

  // The Download button opens a menu that follows it; the button goes after both.
  const menu = download.nextElementSibling?.classList.contains("dropdown-menu") ? download.nextElementSibling : download;
  menu.after(button, status);
  decorated.add(download);
  added.add(button).add(status);
}

// Deck pages show the toolbar above and below the list; any page with a deck's
// Download menu gets the button.
function decorate() {
  for (const stale of document.querySelectorAll(".deckfall-import, .deckfall-import-status")) {
    if (!added.has(stale)) stale.remove();
  }
  for (const download of document.querySelectorAll<HTMLAnchorElement>("a[href*='/deck/download/']")) {
    // The menu's own links download other versions of the same list.
    if (!decorated.has(download) && !download.closest(".dropdown-menu")) addButton(download);
  }
}

decorate();
new MutationObserver(decorate).observe(document.documentElement, { childList: true, subtree: true });

const deckSelect = document.getElementById("deck-select");
const deleteDeck = document.getElementById("delete-deck");
const renameDeck = document.getElementById("rename-deck");
const renameForm = document.getElementById("rename-form");
const renameInput = document.getElementById("rename-input");
const header = document.querySelector("header");
const exportDeck = document.getElementById("export-deck");
let deckHasCards = false;
const importForm = document.getElementById("import-form");
const importText = document.getElementById("import-text");
const importName = document.getElementById("import-name");
const importStatus = document.getElementById("import-status");
const newDeckDialog = document.getElementById("new-deck-dialog");
const newDeckForm = document.getElementById("new-deck-form");
const newDeckName = document.getElementById("new-deck-name");
const summary = document.getElementById("summary");
const cardList = document.getElementById("cards");
const empty = document.getElementById("empty");
const sort = document.getElementById("sort");
const sortDirection = document.getElementById("sort-direction");
const filter = document.getElementById("filter");
const noMatches = document.getElementById("no-matches");

// The sort order is a view preference, kept per browser rather than per deck.
sort.value = localStorage.getItem("deckfall.sort") ?? "name";
let descending = localStorage.getItem("deckfall.sortDirection") === "desc";

const byName = (a, b) => a.name.localeCompare(b.name);
const cardCount = (n) => `${n} card${n === 1 ? "" : "s"}`;

// Compares two cards by the chosen field, in the chosen direction.
function compare(a, b) {
  const direction = descending ? -1 : 1;
  if (sort.value === "name") return direction * byName(a, b);
  // Cards without a known mana value go last in either direction, and cards
  // with equal values stay in name order.
  if ((a.manaValue == null) !== (b.manaValue == null)) return a.manaValue == null ? 1 : -1;
  return direction * ((a.manaValue ?? 0) - (b.manaValue ?? 0)) || byName(a, b);
}

function renderSortDirection() {
  sortDirection.textContent = descending ? "↓" : "↑";
  sortDirection.title = descending ? "Descending; click for ascending" : "Ascending; click for descending";
  sortDirection.setAttribute("aria-label", descending ? "Sort descending" : "Sort ascending");
}
renderSortDirection();

// Categories in display order. A card with several types goes under the first
// of these that it has, in TYPE_PRECEDENCE order, so an Artifact Creature is a
// creature and an Artifact Land is a land. Two-faced cards use the front face.
const CATEGORIES = ["Creatures", "Planeswalkers", "Battles", "Artifacts", "Enchantments", "Instants", "Sorceries", "Lands", "Other", "Unknown"];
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

function category(card) {
  if (card.typeLine == null) return "Unknown"; // Details not fetched yet.
  // Supertypes and types come before the "—" that starts the subtypes.
  const types = card.typeLine.split(" // ")[0].split(" — ")[0].split(" ");
  return TYPE_PRECEDENCE.find(([type]) => types.includes(type))?.[1] ?? "Other";
}

// The same page serves the toolbar popup and Firefox's sidebar (?panel).
document.body.classList.toggle("panel", new URLSearchParams(location.search).has("panel"));

// Renders "{2}{W/U} // {R}" as Scryfall's symbol images, keeping " // ".
function manaCost(cost) {
  const span = document.createElement("span");
  span.className = "mana";
  for (const part of cost.split(/(\{[^}]+\}| \/\/ )/).filter(Boolean)) {
    if (!part.startsWith("{")) {
      const separator = document.createElement("span");
      separator.className = "separator";
      separator.textContent = part.trim();
      span.append(separator);
      continue;
    }
    const symbol = document.createElement("img");
    symbol.src = `https://svgs.scryfall.io/card-symbols/${part.slice(1, -1).replaceAll("/", "")}.svg`;
    symbol.alt = part;
    span.append(symbol);
  }
  return span;
}

function render(state) {
  const deck = DeckStore.activeDeck(state);
  // Redrawing replaces the hovered row without a mouseleave, so drop the
// preview, shown or pending.
  hidePreview();

  deckSelect.replaceChildren(
    ...state.decks.map((d) => new Option(d.name, d.id, false, d.id === state.activeDeckId)),
  );
  deckSelect.disabled = renameDeck.disabled = deleteDeck.disabled = !deck;
  deckHasCards = Boolean(deck) && DeckStore.allCards(deck).length > 0;
  exportDeck.disabled = !deckHasCards;
  refreshDeck.disabled = fetching || !deckHasCards;

  // Without a deck there is nothing to sort, and the summary is a sentence.
  document.getElementById("toolbar").classList.toggle("no-deck", !deck);
  if (!deck) {
    summary.textContent = "No decks yet. Create one, or add a card and a deck is made for you.";
    cardList.replaceChildren();
    empty.hidden = filter.hidden = noMatches.hidden = true;
    return;
  }

  const total = count(deck.cards);
  // The total counts the main deck only, as deck sizes are usually given.
  summary.textContent =
    cardCount(total) + (deck.sideboard?.length ? ` · ${count(deck.sideboard)} in sideboard` : "");
  empty.hidden = deckHasCards;
  filter.hidden = !deckHasCards;

  // The filter narrows the list; the summary above keeps the deck's totals,
  // and each heading counts the cards it shows.
  const cards = deck.cards.filter(matchesFilter);
  const sideboard = (deck.sideboard ?? []).filter(matchesFilter);
  noMatches.hidden = !deckHasCards || cards.length + sideboard.length > 0;

  // Sorting before grouping keeps the chosen order within each category.
  const groups = Map.groupBy(cards.toSorted(compare), category);
  cardList.replaceChildren(
    ...CATEGORIES.filter((name) => groups.has(name)).flatMap((name) => [
      categoryHeading(name, groups.get(name)),
      ...groups.get(name).map((card) => cardRow(deck, card, "cards")),
    ]),
    ...(sideboard.length
      ? [
          categoryHeading("Sideboard", sideboard, "sideboard"),
          ...sideboard.toSorted(compare).map((card) => cardRow(deck, card, "sideboard")),
        ]
      : []),
  );
}

const count = (cards) => cards.reduce((sum, c) => sum + c.quantity, 0);

// Case- and accent-insensitive, so "seance" finds "Séance".
const fold = (text) => text.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();

// Whether a card's name or type line contains the filter text.
function matchesFilter(card) {
  const query = fold(filter.value.trim());
  return !query || fold(card.name).includes(query) || fold(card.typeLine ?? "").includes(query);
}

function categoryHeading(name, cards, extraClass = "") {
  const heading = document.createElement("li");
  heading.className = `category ${extraClass}`.trim();
  const quantity = document.createElement("span");
  quantity.textContent = count(cards);
  heading.append(name, quantity);
  return heading;
}

// Resting on a card's name for SHOW_DELAY shows its image, front face for
// two-faced cards, so moving across the list does not flash previews.
// Resting on the row for PRELOAD_DELAY first loads the image, so it is ready
// by the time the preview shows; passing over rows loads nothing.
const preview = document.getElementById("preview");
const PRELOAD_DELAY = 100; // milliseconds
const SHOW_DELAY = 500; // milliseconds
let showTimer;
let pointer; // the latest pointer event over the hovered name
const preloaded = new Set();

// Scryfall's image server names files by card id, so no API request is needed.
function imageUrl(card) {
  const id = card.id;
  return /^[0-9a-f-]{36}$/.test(id) ? `https://cards.scryfall.io/normal/front/${id[0]}/${id[1]}/${id}.jpg` : null;
}

function preload(card) {
  const url = imageUrl(card);
  if (!url || preloaded.has(url)) return;
  preloaded.add(url);
  new Image().src = url;
}

function schedulePreview(card, event) {
  const url = imageUrl(card);
  if (!url) return;
  pointer = event;
  showTimer = setTimeout(() => {
    preview.src = url;
    preview.alt = card.name;
    preview.hidden = false;
    placePreview(pointer);
  }, SHOW_DELAY);
}

function followPointer(event) {
  pointer = event;
  if (!preview.hidden) placePreview(event);
}

// Puts the image beside the pointer, on whichever side has more room, and
// keeps it inside the window, shrinking it in a short popup.
function placePreview(event) {
  const margin = 8;
  const height = Math.min(320, innerHeight - 2 * margin);
  const width = Math.round(height * (488 / 680));
  preview.style.height = `${height}px`;
  preview.style.width = `${width}px`;
  const left = event.clientX > innerWidth / 2 ? event.clientX - width - 16 : event.clientX + 16;
  preview.style.left = `${Math.max(margin, Math.min(left, innerWidth - width - margin))}px`;
  preview.style.top = `${Math.max(margin, Math.min(event.clientY - height / 2, innerHeight - height - margin))}px`;
}

function hidePreview() {
  clearTimeout(showTimer);
  preview.hidden = true;
  preview.removeAttribute("src");
}

// A broken image, such as for a card Scryfall no longer has, shows nothing.
preview.addEventListener("error", hidePreview);

function rowButton(text, title, onClick, className = "") {
  const button = document.createElement("button");
  button.type = "button";
  button.className = className;
  button.textContent = text;
  button.title = title;
  button.addEventListener("click", onClick);
  return button;
}

// A row for a card on a board: "cards" for the main deck, or "sideboard".
function cardRow(deck, card, board) {
  const item = document.createElement("li");

  const quantity = document.createElement("span");
  quantity.className = "quantity";
  quantity.textContent = `${card.quantity}×`;

  // The name fills the row's free space; only its text links to the card on
  // Scryfall and shows the preview.
  const name = document.createElement("span");
  name.className = "name";
  const text = document.createElement(card.uri ? "a" : "span");
  text.textContent = card.name;
  if (card.uri) {
    text.href = card.uri;
    text.target = "_blank";
  }
  text.addEventListener("mouseenter", (event) => schedulePreview(card, event));
  text.addEventListener("mousemove", followPointer);
  text.addEventListener("mouseleave", hidePreview);
  name.append(text);

  let preloadTimer;
  item.addEventListener("mouseenter", () => (preloadTimer = setTimeout(() => preload(card), PRELOAD_DELAY)));
  item.addEventListener("mouseleave", () => clearTimeout(preloadTimer));

  item.append(
    quantity,
    name,
    manaCost(card.manaCost ?? ""),
    board === "sideboard"
      ? rowButton("↑", "Move one copy to the main deck", () => DeckStore.moveCard(deck.id, card.name, "sideboard", "cards"))
      : rowButton("↓", "Move one copy to the sideboard", () => DeckStore.moveCard(deck.id, card.name, "cards", "sideboard")),
    rowButton("+", "Add one copy", () => DeckStore.changeQuantity(deck.id, card.name, 1, board)),
    rowButton("−", "Remove one copy", () => DeckStore.changeQuantity(deck.id, card.name, -1, board)),
    rowButton(
      "×",
      `Remove from ${board === "sideboard" ? "sideboard" : "deck"}`,
      () => DeckStore.removeCard(deck.id, card.name, board),
      "danger",
    ),
  );
  return item;
}

deckSelect.addEventListener("change", () => {
  // Each deck starts unfiltered.
  filter.value = "";
  DeckStore.setActiveDeck(deckSelect.value);
});

filter.addEventListener("input", async () => render(await DeckStore.load()));
filter.addEventListener("keydown", async (event) => {
  if (event.key === "Escape" && filter.value) {
    event.preventDefault(); // Clear the filter, not close the popup.
    filter.value = "";
    render(await DeckStore.load());
  }
});

sort.addEventListener("change", async () => {
  localStorage.setItem("deckfall.sort", sort.value);
  render(await DeckStore.load());
});

sortDirection.addEventListener("click", async () => {
  descending = !descending;
  localStorage.setItem("deckfall.sortDirection", descending ? "desc" : "asc");
  renderSortDirection();
  render(await DeckStore.load());
});

// Renaming swaps the deck selector for a text field until saved or cancelled.
function showRename(renaming) {
  header.hidden = renaming;
  renameForm.hidden = !renaming;
}

renameDeck.addEventListener("click", async () => {
  const deck = DeckStore.activeDeck(await DeckStore.load());
  if (!deck) return;
  renameInput.value = deck.name;
  showRename(true);
  renameInput.select();
});

renameForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const name = renameInput.value.trim();
  if (name) await DeckStore.renameDeck(deckSelect.value, name);
  showRename(false);
});

document.getElementById("rename-cancel").addEventListener("click", () => showRename(false));
renameInput.addEventListener("keydown", (event) => {
  if (event.key === "Escape") {
    event.preventDefault(); // Keep the popup open.
    showRename(false);
  }
});

deleteDeck.addEventListener("click", async () => {
  const deck = DeckStore.activeDeck(await DeckStore.load());
  if (deck && confirm(`Delete "${deck.name}"?`)) DeckStore.deleteDeck(deck.id);
});

// "+ New" asks for a name in a dialog; creating the deck makes it active.
document.getElementById("new-deck").addEventListener("click", () => {
  newDeckForm.reset();
  newDeckDialog.showModal();
  newDeckName.focus();
});

newDeckForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const name = newDeckName.value.trim();
  if (!name) return;
  await DeckStore.createDeck(name);
  newDeckDialog.close();
});

document.getElementById("new-deck-cancel").addEventListener("click", () => newDeckDialog.close());
newDeckDialog.addEventListener("keydown", (event) => {
  if (event.key === "Escape") {
    event.preventDefault(); // Close the dialog, not the popup.
    newDeckDialog.close();
  }
});

// Export copies the deck as "4 Lightning Bolt" lines, followed by a blank line,
// a "Sideboard" header, and the sideboard: the format Arena, Moxfield,
// Archidekt, and Deckfall's own import read.
exportDeck.addEventListener("click", async () => {
  const deck = DeckStore.activeDeck(await DeckStore.load());
  if (!deck) return;
  const lines = (cards) => cards.toSorted(byName).map((c) => `${c.quantity} ${c.name}`);
  const sideboard = deck.sideboard ?? [];
  const list = [...lines(deck.cards), ...(sideboard.length ? ["", "Sideboard", ...lines(sideboard)] : [])];
  try {
    await navigator.clipboard.writeText(list.join("\n") + "\n");
    showImportStatus(`Copied ${describeCounts(count(deck.cards), count(sideboard))} from "${deck.name}" to the clipboard.`);
  } catch {
    showImportStatus("Could not copy to the clipboard.", true);
  }
});

function showImportStatus(message, failed = false) {
  importStatus.hidden = !message;
  importStatus.classList.toggle("failed", failed);
  importStatus.querySelector("span").textContent = message;
}
importStatus.querySelector("button").addEventListener("click", () => showImportStatus(""));

// "60 cards and 15 in the sideboard", or "60 cards" without a sideboard.
function describeCounts(main, side) {
  return cardCount(main) + (side ? ` and ${side} in the sideboard` : "");
}

// Section headers and the board their cards go to; null skips the section.
const SECTIONS = [
  [/^(deck|main(deck|board)?|commander|companion)$/i, "cards"],
  [/^(sideboard|sb)$/i, "sideboard"],
  [/^maybe(board)?$/i, null],
];

// Reads "4 Lightning Bolt", "4x Lightning Bolt", or "Lightning Bolt", ignoring
// a trailing set and collector number such as "(2XM) 117" and foil marks such
// as "*F*", and skipping comments. Returns { board, quantity, name } entries.
// Cards go to the sideboard after a "Sideboard" header or with an "SB:"
// prefix. A list with neither, as MTGO writes, starts its sideboard after the
// first blank line that follows a card.
function parseDeckList(text) {
  const lines = text.split("\n").map((l) => l.trim());
  const header = (line) => SECTIONS.find(([pattern]) => pattern.test(line.replace(/:$/, "").trim()));
  const marksSideboard = lines.some((line) => header(line) || /^SB:/i.test(line));
  const entries = [];
  let board = "cards";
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
    const match = line.match(/^(?:(\d+)\s*x?\s+)?(.+?)(?:\s+\([A-Za-z0-9]+\)(?:\s+\S+)?)?(?:\s+\*[A-Za-z]+\*)?$/);
    if (match) entries.push({ board: lineBoard, quantity: Number(match[1] ?? 1), name: match[2] });
  }
  return entries;
}

document.getElementById("import-deck").addEventListener("click", () => {
  importForm.hidden = false;
  importText.focus();
});

document.getElementById("import-cancel").addEventListener("click", () => {
  importForm.hidden = true;
  importForm.reset();
});

importForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const entries = parseDeckList(importText.value);
  if (entries.length === 0) {
    showImportStatus("No cards found in that list.", true);
    return;
  }

  const submit = importForm.querySelector("button[type=submit]");
  submit.disabled = true;
  showImportStatus(`Looking up ${cardCount(entries.length)} on Scryfall…`);
  // Entries merge by Scryfall's name within each board, so "Delver of
  // Secrets" and its full two-faced name become one entry.
  const boards = { cards: new Map(), sideboard: new Map() };
  const notFound = [];
  try {
    for (const entry of entries) {
      const card = await DeckStore.findCard(entry.name);
      const merged = boards[entry.board];
      if (!card) notFound.push(entry.name);
      else if (merged.has(card.name)) merged.get(card.name).quantity += entry.quantity;
      else merged.set(card.name, { ...card, quantity: entry.quantity });
      // Scryfall asks for 50 to 100 ms between requests.
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
  } catch {
    showImportStatus("Could not reach Scryfall. Nothing was imported.", true);
    return;
  } finally {
    submit.disabled = false;
  }

  const cards = [...boards.cards.values()];
  const sideboard = [...boards.sideboard.values()];
  if (cards.length + sideboard.length === 0) {
    showImportStatus(`None of these cards are on Scryfall: ${notFound.join(", ")}.`, true);
    return;
  }
  const name = importName.value.trim() || "Imported deck";
  await DeckStore.importDeck(name, cards, sideboard);
  importForm.hidden = true;
  importForm.reset();
  showImportStatus(
    `Imported ${describeCounts(count(cards), count(sideboard))} into "${name}".` +
      (notFound.length ? ` Could not find: ${notFound.join(", ")}.` : ""),
    notFound.length > 0,
  );
});

const fetchStatus = document.getElementById("fetch-status");
const retryFetch = document.getElementById("retry-fetch");
const dismissFetch = document.getElementById("dismiss-fetch");
const refreshDeck = document.getElementById("refresh-deck");
let fetching = false;

function renderFetchStatus(status) {
  fetching = status?.state === "fetching";
  refreshDeck.disabled = fetching || !deckHasCards;
  fetchStatus.hidden = !status;
  if (!status) return;
  fetchStatus.classList.toggle("failed", status.state === "failed");
  fetchStatus.querySelector("span").textContent = {
    fetching: `Fetching details for ${cardCount(status.total)} from Scryfall…`,
    done: `Updated details for ${cardCount(status.total)}.`,
    failed: `Could not get details for ${cardCount(status.failed)} from Scryfall.`,
  }[status.state];
  retryFetch.hidden = status.state !== "failed";
  dismissFetch.hidden = fetching;
}

// The background script does the fetching, so it finishes even if the popup
// closes; the banner follows its progress.
retryFetch.addEventListener("click", () => chrome.runtime.sendMessage("retry"));
refreshDeck.addEventListener("click", () => chrome.runtime.sendMessage("refresh"));
dismissFetch.addEventListener("click", () => DeckStore.setFetchStatus(null));

DeckStore.load().then(render);
DeckStore.onChange(render);
DeckStore.loadFetchStatus().then(renderFetchStatus);
DeckStore.onFetchStatusChange(renderFetchStatus);

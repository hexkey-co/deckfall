// Deck state shared by the content script and the popup, kept in
// chrome.storage.local under one key:
//
//   { activeDeckId, decks: [{ id, name, cards: [entry], sideboard: [entry] }] }
//   entry: { id, name, manaCost, manaValue, typeLine, image, uri, quantity }
//
// cards is the main deck. Decks saved before sideboards existed have no
// sideboard property; boardOf treats it as empty.
//
// A deck holds one entry per card name, whatever the printing; id, image, and
// uri come from the first printing added. manaCost is Scryfall's notation,
// such as "{1}{R} // {R}", manaValue its number, such as 2, and typeLine the
// card's types, such as "Creature — Human Wizard // Instant". All three are
// missing when the API could not be reached.

const DeckStore = (() => {
  const KEY = "deckfall";
  const STATUS_KEY = "deckfall.fetchStatus";
  // The deck that adding a card creates when there is none.
  const DEFAULT_DECK_NAME = "My deck";

  async function load() {
    const stored = await chrome.storage.local.get(KEY);
    return stored[KEY] ?? { activeDeckId: null, decks: [] };
  }

  // Read-modify-write under a lock, so concurrent updates from the popup and
  // the sidebar cannot overwrite each other's changes.
  function update(change) {
    return navigator.locks.request(KEY, async () => {
      const state = await load();
      change(state);
      await chrome.storage.local.set({ [KEY]: state });
      return state;
    });
  }

  function newDeck(state, name) {
    const deck = { id: crypto.randomUUID(), name, cards: [], sideboard: [] };
    state.decks.push(deck);
    state.activeDeckId = deck.id;
    return deck;
  }

  // A deck's main deck ("cards") or sideboard ("sideboard") entries.
  function boardOf(deck, board) {
    return (deck[board] ??= []);
  }

  // Every entry in a deck, main deck first.
  function allCards(deck) {
    return [...deck.cards, ...(deck.sideboard ?? [])];
  }

  function activeDeck(state) {
    return state.decks.find((d) => d.id === state.activeDeckId) ?? null;
  }

  // Card details from Scryfall's API as a Map from Scryfall id to details,
  // missing the cards it could not find or when it cannot be reached. Asks
  // for up to 75 cards per request, the API's limit.
  async function fetchDetails(scryfallIds) {
    const found = new Map();
    for (let i = 0; i < scryfallIds.length; i += 75) {
      try {
        const response = await fetch("https://api.scryfall.com/cards/collection", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ identifiers: scryfallIds.slice(i, i + 75).map((id) => ({ id })) }),
        });
        if (!response.ok) continue;
        for (const data of (await response.json()).data) found.set(data.id, details(data));
      } catch {
        // Leave this batch's cards without details.
      }
    }
    return found;
  }

  // The details Deckfall keeps from a Scryfall card object. Transform cards
  // keep their cost on the faces; the back face has none.
  function details(data) {
    return {
      manaCost: data.mana_cost ?? data.card_faces?.[0]?.mana_cost ?? "",
      manaValue: data.cmc ?? data.card_faces?.[0]?.cmc ?? null,
      typeLine: data.type_line ?? data.card_faces?.[0]?.type_line ?? null,
    };
  }

  // Looks a card up by name as deck lists write it: the full name or either
  // face of a two-faced card, in any case. Returns a deck entry without a
  // quantity, or null when Scryfall has no such card; throws when Scryfall
  // cannot be reached. Scryfall's batch endpoint is not used here because it
  // matches names by face, so "Lightning Bolt" can return another card.
  async function findCard(name) {
    const response = await fetch(`https://api.scryfall.com/cards/named?exact=${encodeURIComponent(name)}`);
    if (response.status === 404) return null;
    if (!response.ok) throw new Error(`Scryfall answered ${response.status}`);
    const data = await response.json();
    return {
      id: data.id,
      name: data.name,
      image: (data.image_uris ?? data.card_faces?.[0]?.image_uris)?.normal ?? null,
      uri: data.scryfall_uri.split("?")[0],
      ...details(data),
    };
  }

  return {
    load,
    activeDeck,
    allCards,
    DEFAULT_DECK_NAME,
    fetchDetails,
    findCard,

    // Whether a saved card lacks details that fetchDetails provides.
    lacksDetails: (card) => card.manaValue == null || card.typeLine == null,

    // The background fetch of missing details, for the deck view to show:
    // { state: "fetching" | "done" | "failed", total, failed }, or null.
    loadFetchStatus: async () => (await chrome.storage.local.get(STATUS_KEY))[STATUS_KEY] ?? null,

    setFetchStatus: (status) =>
      status ? chrome.storage.local.set({ [STATUS_KEY]: status }) : chrome.storage.local.remove(STATUS_KEY),

    onFetchStatusChange(listener) {
      chrome.storage.onChanged.addListener((changes, area) => {
        if (area === "local" && STATUS_KEY in changes) listener(changes[STATUS_KEY].newValue ?? null);
      });
    },

    onChange(listener) {
      chrome.storage.onChanged.addListener((changes, area) => {
        if (area === "local" && KEY in changes) {
          listener(changes[KEY].newValue ?? { activeDeckId: null, decks: [] });
        }
      });
    },

    createDeck: (name) => update((s) => newDeck(s, name)),

    // Creates a deck holding the given main deck and sideboard entries and
    // makes it the active deck.
    importDeck: (name, cards, sideboard) =>
      update((s) => {
        Object.assign(newDeck(s, name), { cards, sideboard });
      }),

    deleteDeck: (deckId) =>
      update((s) => {
        s.decks = s.decks.filter((d) => d.id !== deckId);
        if (s.activeDeckId === deckId) s.activeDeckId = s.decks[0]?.id ?? null;
      }),

    renameDeck: (deckId, name) =>
      update((s) => {
        const deck = s.decks.find((d) => d.id === deckId);
        if (deck) deck.name = name;
      }),

    setActiveDeck: (deckId) =>
      update((s) => {
        s.activeDeckId = deckId;
      }),

    // Adds one copy to a board of the active deck ("cards" for the main deck,
    // or "sideboard"), creating a deck if there is none.
    addCard: (card, board = "cards") =>
      update((s) => {
        const deck = activeDeck(s) ?? newDeck(s, DEFAULT_DECK_NAME);
        const entries = boardOf(deck, board);
        const entry = entries.find((c) => c.name === card.name);
        if (!entry) {
          entries.push({ ...card, quantity: 1 });
          return;
        }
        entry.quantity += 1;
        // Fill in details the entry lacks, such as when it was added offline.
        for (const [key, value] of Object.entries(card)) entry[key] ??= value;
      }),

    // Changes a card's quantity on a board ("cards" for the main deck, or
    // "sideboard"); the card leaves that board at zero.
    changeQuantity: (deckId, cardName, delta, board = "cards") =>
      update((s) => {
        const deck = s.decks.find((d) => d.id === deckId);
        const entries = deck && boardOf(deck, board);
        const entry = entries?.find((c) => c.name === cardName);
        if (!entry) return;
        entry.quantity += delta;
        if (entry.quantity <= 0) deck[board] = entries.filter((c) => c !== entry);
      }),

    // Applies a Map from Scryfall id to details, as fetchDetails returns.
    setDetails: (detailsById) =>
      update((s) => {
        for (const card of s.decks.flatMap(allCards)) {
          if (detailsById.has(card.id)) Object.assign(card, detailsById.get(card.id));
        }
      }),

    // Moves one copy of a card between the main deck ("cards") and the
    // sideboard ("sideboard"), merging into any entry already on the target.
    moveCard: (deckId, cardName, from, to) =>
      update((s) => {
        const deck = s.decks.find((d) => d.id === deckId);
        const source = deck && boardOf(deck, from);
        const entry = source?.find((c) => c.name === cardName);
        if (!entry) return;
        const target = boardOf(deck, to);
        const existing = target.find((c) => c.name === cardName);
        if (existing) existing.quantity += 1;
        else target.push({ ...entry, quantity: 1 });
        entry.quantity -= 1;
        if (entry.quantity <= 0) deck[from] = source.filter((c) => c !== entry);
      }),

    removeCard: (deckId, cardName, board = "cards") =>
      update((s) => {
        const deck = s.decks.find((d) => d.id === deckId);
        if (deck) deck[board] = boardOf(deck, board).filter((c) => c.name !== cardName);
      }),
  };
})();

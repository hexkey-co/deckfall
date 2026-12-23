// Deck state shared by the content script and the popup, kept in
// chrome.storage.local under one key:
//
//   { activeDeckId, decks: [{ id, name, cards: [{ id, name, manaCost, image, uri, quantity }] }] }
//
// A deck holds one entry per card name, whatever the printing; id, image, and
// uri come from the first printing added. manaCost is Scryfall's notation,
// such as "{1}{R} // {R}"; it is missing when the API could not be reached.

const DeckStore = (() => {
  const KEY = "deckfall";

  async function load() {
    const stored = await chrome.storage.local.get(KEY);
    return stored[KEY] ?? { activeDeckId: null, decks: [] };
  }

  async function update(change) {
    const state = await load();
    change(state);
    await chrome.storage.local.set({ [KEY]: state });
    return state;
  }

  function newDeck(state, name) {
    const deck = { id: crypto.randomUUID(), name, cards: [] };
    state.decks.push(deck);
    state.activeDeckId = deck.id;
    return deck;
  }

  function activeDeck(state) {
    return state.decks.find((d) => d.id === state.activeDeckId) ?? null;
  }

  return {
    load,
    activeDeck,

    onChange(listener) {
      chrome.storage.onChanged.addListener((changes, area) => {
        if (area === "local" && KEY in changes) {
          listener(changes[KEY].newValue ?? { activeDeckId: null, decks: [] });
        }
      });
    },

    createDeck: (name) => update((s) => newDeck(s, name)),

    deleteDeck: (deckId) =>
      update((s) => {
        s.decks = s.decks.filter((d) => d.id !== deckId);
        if (s.activeDeckId === deckId) s.activeDeckId = s.decks[0]?.id ?? null;
      }),

    setActiveDeck: (deckId) =>
      update((s) => {
        s.activeDeckId = deckId;
      }),

    // Adds one copy to the active deck, creating a deck if there is none.
    addCard: (card) =>
      update((s) => {
        const deck = activeDeck(s) ?? newDeck(s, "My deck");
        const entry = deck.cards.find((c) => c.name === card.name);
        if (!entry) {
          deck.cards.push({ ...card, quantity: 1 });
          return;
        }
        entry.quantity += 1;
        // Fill in details the entry lacks, such as when it was added offline.
        for (const [key, value] of Object.entries(card)) entry[key] ??= value;
      }),

    // Changes a card's quantity; the card leaves the deck at zero.
    changeQuantity: (deckId, cardName, delta) =>
      update((s) => {
        const deck = s.decks.find((d) => d.id === deckId);
        const entry = deck?.cards.find((c) => c.name === cardName);
        if (!entry) return;
        entry.quantity += delta;
        if (entry.quantity <= 0) deck.cards = deck.cards.filter((c) => c !== entry);
      }),

    removeCard: (deckId, cardName) =>
      update((s) => {
        const deck = s.decks.find((d) => d.id === deckId);
        if (deck) deck.cards = deck.cards.filter((c) => c.name !== cardName);
      }),
  };
})();

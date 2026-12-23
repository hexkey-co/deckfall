// Deck state shared by the content script and the popup, kept in
// chrome.storage.local under one key:
//
//   { activeDeckId, decks: [{ id, name, cards: [{ id, name, printing, image, uri, quantity }] }] }
//
// Card ids are Scryfall card ids, so each printing is its own entry.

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
        const entry = deck.cards.find((c) => c.id === card.id);
        if (entry) entry.quantity += 1;
        else deck.cards.push({ ...card, quantity: 1 });
      }),

    // Changes a card's quantity; the card leaves the deck at zero.
    changeQuantity: (deckId, cardId, delta) =>
      update((s) => {
        const deck = s.decks.find((d) => d.id === deckId);
        const entry = deck?.cards.find((c) => c.id === cardId);
        if (!entry) return;
        entry.quantity += delta;
        if (entry.quantity <= 0) deck.cards = deck.cards.filter((c) => c !== entry);
      }),

    removeCard: (deckId, cardId) =>
      update((s) => {
        const deck = s.decks.find((d) => d.id === deckId);
        if (deck) deck.cards = deck.cards.filter((c) => c.id !== cardId);
      }),
  };
})();

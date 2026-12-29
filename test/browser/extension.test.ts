// Drives the built extension in real Firefox and Chrome against live
// Scryfall: the buttons on Scryfall, the deck view, and the background fetch.
// Run with `npm run test:browser`, which builds first. A Scryfall outage or
// change to its pages fails these tests without any change to Deckfall.

import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { after, before, describe, test } from "node:test";
import { By, Key, until } from "selenium-webdriver";
import type { Entry, State } from "../../src/deck.ts";
import {
  type Browser,
  type BrowserName,
  click,
  eventually,
  listText,
  reset,
  rowButton,
  sendMessage,
  start,
  stored,
  text,
} from "./harness.ts";

const BOLT = { id: "7673784e-db4b-43a1-8d55-1bb9fc1e284f", name: "Lightning Bolt" };
const DORAN: Entry = {
  id: "not-a-scryfall-id",
  name: "Doran, the Siege Tower",
  manaCost: "{W}{B}{G}",
  manaValue: 3,
  typeLine: "Legendary Creature — Treefolk Shaman",
  uri: "https://scryfall.com/card/tsr/277",
  legalities: { commander: "legal", modern: "not_legal" },
  deckLimit: null,
  gameChanger: false,
  prices: { usd: 1.5, eur: 1.25, tix: null },
  quantity: 1,
};
const CHAPEL: Entry = {
  id: "x-chapel",
  name: "Isolated Chapel",
  manaCost: "",
  manaValue: 0,
  typeLine: "Land",
  legalities: { commander: "legal", modern: "legal" },
  deckLimit: null,
  gameChanger: false,
  prices: { usd: 1.5, eur: 1.25, tix: null },
  quantity: 1,
};

// One deck, "Doran", holding Doran, a Chapel, and two Bolts saved without
// details, as when added offline.
function doranDeck(): State {
  return {
    activeDeckId: "d1",
    decks: [{ id: "d1", name: "Doran", cards: [{ ...BOLT, quantity: 2 }, DORAN, CHAPEL], sideboard: [] }],
  };
}

const RATS_ID = "75f47b6e-9557-4853-b8d6-7602a91c59a7";

const deckOf = (state: State, id = state.activeDeckId) => state.decks.find((d) => d.id === id)!;

for (const name of ["firefox", "chrome"] satisfies BrowserName[]) {
  describe(name, { timeout: 180_000 }, () => {
    let browser: Browser;
    const d = () => browser.driver;

    before(async () => {
      browser = await start(name);
      await browser.openDeckView();
    });
    after(() => browser?.quit());

    test("with no decks, the deck view says how to start", async () => {
      await reset(d(), null);
      assert.match(await text(d(), "summary"), /^No decks yet/);
    });

    test("the background script fetches missing details and the banner reports it", async () => {
      const state = doranDeck();
      deckOf(state).sideboard!.push({ id: RATS_ID, name: "Relentless Rats", quantity: 1 });
      await reset(d(), state);
      assert.match(await listText(d()), /UNKNOWN \| 2 \| 2× \| Lightning Bolt/);
      await sendMessage(d(), "retry");
      await eventually(d(), async () => (await text(d(), "fetch-status")).startsWith("Updated details for 2 cards."));
      const saved = deckOf((await stored(d())).deckfall);
      // Relentless Rats' text says a deck can have any number of it.
      assert.equal(saved.sideboard?.[0]?.deckLimit, "any");
      assert.equal(saved.sideboard?.[0]?.gameChanger, false);
      const bolt = saved.cards.find((c) => c.name === BOLT.name);
      assert.equal(bolt?.deckLimit, null);
      assert.equal(bolt?.typeLine, "Instant");
      assert.equal(bolt?.manaValue, 1);
      assert.equal(bolt?.legalities?.commander, "legal");
      // Lightning Bolt has many printings; the cheapest costs well under $5.
      assert.ok(typeof bolt?.prices?.usd === "number" && bolt.prices.usd < 5, JSON.stringify(bolt?.prices));
      await eventually(d(), async () => /CREATURES.*INSTANTS.*LANDS/.test(await listText(d())));
    });

    test("row buttons add copies, move them to the sideboard and back, and remove cards", async () => {
      await reset(d(), doranDeck());
      await click(d(), await rowButton(d(), BOLT.name, "+"));
      await click(d(), await rowButton(d(), BOLT.name, "↓"));
      assert.equal(await text(d(), "summary"), "4 cards · 1 in sideboard");
      let deck = deckOf((await stored(d())).deckfall);
      assert.equal(deck.cards.find((c) => c.name === BOLT.name)?.quantity, 2);
      assert.equal(deck.sideboard?.[0]?.quantity, 1);

      await click(d(), await rowButton(d(), BOLT.name, "↑", "sideboard"));
      await click(d(), await rowButton(d(), CHAPEL.name, "×"));
      await click(d(), await rowButton(d(), DORAN.name, "−"));
      deck = deckOf((await stored(d())).deckfall);
      assert.deepEqual(
        deck.cards.map((c) => [c.name, c.quantity]),
        [[BOLT.name, 3]],
      );
      assert.deepEqual(deck.sideboard, []);
    });

    test("removals offer an undo bar, and Ctrl+Z or U undo them even after it closes", async () => {
      await reset(d(), doranDeck());
      const bar = d().findElement(By.id("undo"));
      const names = async () => deckOf((await stored(d())).deckfall).cards.map((c) => `${c.quantity} ${c.name}`);
      const original = await names();

      await click(d(), await rowButton(d(), CHAPEL.name, "×"));
      assert.equal(await text(d(), "undo"), "Removed 1× Isolated Chapel\nUndo\n×");
      await click(d(), d().findElement(By.id("undo-button")));
      assert.deepEqual(await names(), original);
      assert.equal(await bar.isDisplayed(), false);

      // The last copy going with − is a removal too; U undoes it.
      await click(d(), await rowButton(d(), DORAN.name, "−"));
      assert.match(await text(d(), "undo"), /^Removed 1× Doran, the Siege Tower/);
      // Typing in the filter types, rather than undoing.
      const filter = d().findElement(By.id("filter"));
      await filter.sendKeys("u");
      assert.equal(await filter.getAttribute("value"), "u");
      await filter.sendKeys(Key.BACK_SPACE);
      await d().executeScript("document.activeElement.blur();");
      await d().actions().sendKeys("u").perform();
      await d().sleep(400);
      assert.deepEqual(await names(), original);

      await click(d(), await rowButton(d(), BOLT.name, "×"));
      await d().actions().keyDown(Key.CONTROL).sendKeys("z").keyUp(Key.CONTROL).perform();
      await d().sleep(400);
      assert.deepEqual(await names(), original);

      // Left alone, the bar closes after its countdown, and the keys still undo,
      // walking back through earlier removals.
      await click(d(), await rowButton(d(), BOLT.name, "×"));
      await click(d(), await rowButton(d(), CHAPEL.name, "×"));
      await d().actions().move({ x: 1, y: 1 }).perform();
      await eventually(d(), async () => !(await bar.isDisplayed()), 10_000);
      await d().actions().sendKeys("u").perform();
      await d().sleep(400);
      assert.deepEqual(await names(), ["1 Doran, the Siege Tower", "1 Isolated Chapel"]);
      await d().actions().sendKeys("u").perform();
      await d().sleep(400);
      assert.deepEqual(await names(), original);
      assert.equal(await bar.isDisplayed(), false);

      // A removal from another deck waits until that deck is active again.
      await click(d(), await rowButton(d(), DORAN.name, "×"));
      await d().findElement(By.id("new-deck")).click();
      await d().findElement(By.id("new-deck-name")).sendKeys("Other", Key.ENTER);
      await d().sleep(400);
      await d().actions().sendKeys("u").perform();
      await d().sleep(400);
      let state = (await stored(d())).deckfall;
      assert.deepEqual(deckOf(state).cards, []);
      assert.ok(!deckOf(state, "d1").cards.some((c) => c.name === DORAN.name));
      // Picking the deck can leave its dropdown focused, which takes U to pick
      // an option, but Ctrl+Z still undoes.
      await d().findElement(By.css("#deck-select option[value=d1]")).click();
      await d().sleep(400);
      await d().executeScript("document.getElementById('deck-select').focus();");
      await d().actions().keyDown(Key.CONTROL).sendKeys("z").keyUp(Key.CONTROL).perform();
      await d().sleep(400);
      state = (await stored(d())).deckfall;
      assert.ok(deckOf(state, "d1").cards.some((c) => c.name === DORAN.name));
    });

    test("sorting by mana cost, descending, keeps the order within each category", async () => {
      const state = doranDeck();
      deckOf(state).cards.push({ ...DORAN, id: "x-2", name: "Doran, Besieged by Time", manaCost: "{1}{W}{B}{G}", manaValue: 4 });
      await reset(d(), state);
      await d().findElement(By.css("#sort option[value=manaValue]")).click();
      await click(d(), d().findElement(By.id("sort-direction")));
      assert.match(await listText(d()), /^CREATURES \| 2 \| 1× \| Doran, Besieged by Time .* 1× \| Doran, the Siege Tower/);
    });

    test("the filter matches the type line, and Escape clears it", async () => {
      await reset(d(), doranDeck());
      const filter = d().findElement(By.id("filter"));
      await filter.sendKeys("SHAMAN");
      await d().sleep(300);
      assert.equal(await listText(d()), "CREATURES | 1 | 1× | Doran, the Siege Tower | ↓ | + | − | ×");
      assert.equal(await text(d(), "summary"), "4 cards"); // the deck's total, not the filtered one
      await filter.sendKeys(Key.ESCAPE);
      await d().sleep(300);
      assert.equal(await filter.getAttribute("value"), "");
      assert.match(await listText(d()), /Isolated Chapel/);
    });

    test("cards the chosen format does not allow get a red row, and the count shows beside the format", async () => {
      const state = doranDeck();
      deckOf(state).cards.push({ id: "x-crypt", name: "Mana Crypt", typeLine: "Artifact", manaValue: 0, legalities: { commander: "banned" }, quantity: 1 });
      await reset(d(), state);
      const illegalRows = () => d().findElements(By.css("#cards li.illegal"));
      assert.equal((await illegalRows()).length, 0);

      await d().findElement(By.css("#format option[value=commander]")).click();
      await eventually(d(), async () => (await illegalRows()).length === 1);
      const [row] = await illegalRows();
      assert.match(await row!.getText(), /Mana Crypt/);
      assert.equal(await row!.getAttribute("title"), "Banned in Commander");
      assert.equal(await text(d(), "format-issues"), "1 card not legal in Commander");
      assert.equal(deckOf((await stored(d())).deckfall).format, "commander");

      // Doran is not legal in Modern; Bolt has no legalities yet, so it stays unmarked.
      await d().findElement(By.css("#format option[value=modern]")).click();
      await eventually(d(), async () => (await text(d(), "format-issues")) === "1 card not legal in Modern");
      assert.match(await (await illegalRows())[0]!.getText(), /Doran, the Siege Tower/);

      await d().findElement(By.css("#format option[value='']")).click();
      await eventually(d(), async () => (await illegalRows()).length === 0);
      assert.equal(await d().findElement(By.id("format-issues")).isDisplayed(), false);
    });

    test("a second copy of a restricted card marks it, counting the sideboard", async () => {
      const state = doranDeck();
      const deck = deckOf(state);
      deck.format = "vintage";
      deck.cards.push({ id: "x-sol", name: "Sol Ring", typeLine: "Artifact", manaValue: 1, legalities: { vintage: "restricted" }, quantity: 1 });
      await reset(d(), state);
      const illegalRows = () => d().findElements(By.css("#cards li.illegal"));
      assert.equal((await illegalRows()).length, 0);

      await click(d(), await rowButton(d(), "Sol Ring", "+"));
      await eventually(d(), async () => (await illegalRows()).length === 1);
      assert.equal(
        await (await illegalRows())[0]!.getAttribute("title"),
        "Restricted in Vintage: one copy at most, counting the sideboard",
      );

      // Moving one copy to the sideboard still leaves two in the deck.
      await click(d(), await rowButton(d(), "Sol Ring", "↓"));
      await eventually(d(), async () => (await illegalRows()).length === 2);
      assert.equal(await text(d(), "format-issues"), "1 card not legal in Vintage");
      await click(d(), await rowButton(d(), "Sol Ring", "×", "sideboard"));
      await eventually(d(), async () => (await illegalRows()).length === 0);
    });

    test("more copies than the format allows marks the card, except basic lands", async () => {
      const state = doranDeck();
      const deck = deckOf(state);
      deck.format = "commander";
      const fetched = { manaValue: 1, legalities: { commander: "legal" as const }, deckLimit: null };
      deck.cards.push(
        { id: "x-sol", name: "Sol Ring", typeLine: "Artifact", ...fetched, quantity: 1 },
        { id: "x-forest", name: "Forest", typeLine: "Basic Land — Forest", ...fetched, quantity: 30 },
      );
      await reset(d(), state);
      const illegalRows = () => d().findElements(By.css("#cards li.illegal"));
      assert.equal((await illegalRows()).length, 0);

      await click(d(), await rowButton(d(), "Sol Ring", "+"));
      await eventually(d(), async () => (await illegalRows()).length === 1);
      const [row] = await illegalRows();
      assert.match(await row!.getText(), /2× \| Sol Ring|2×\nSol Ring/);
      assert.equal(await row!.getAttribute("title"), "Commander allows one copy at most");
      assert.equal(await text(d(), "format-issues"), "1 card not legal in Commander");

      // Commander has no sideboard, so a copy moved there is not in the deck.
      await click(d(), await rowButton(d(), "Sol Ring", "↓"));
      await eventually(d(), async () => (await illegalRows()).length === 0);
      assert.match(await listText(d()), /SIDEBOARD \| 1 \| 1× \| Sol Ring/);
    });

    test("Commander decks badge their Game Changers and count them beside the format", async () => {
      const state = doranDeck();
      const deck = deckOf(state);
      deck.format = "commander";
      const rhystic = { id: "x-rhystic", name: "Rhystic Study", typeLine: "Enchantment", manaValue: 3, legalities: { commander: "legal" as const }, deckLimit: null, gameChanger: true, quantity: 1 };
      deck.cards.push(rhystic);
      deck.sideboard!.push({ ...rhystic, id: "x-rift", name: "Cyclonic Rift", typeLine: "Instant" });
      await reset(d(), state);

      const badged = async () => {
        const rows = await d().findElements(By.xpath('//li[span[@class="game-changer"]]//span[@class="name"]'));
        return Promise.all(rows.map((r) => r.getText()));
      };
      // The sideboard's Cyclonic Rift is marked but not counted: it is not in a Commander deck.
      assert.deepEqual(await badged(), ["Rhystic Study", "Cyclonic Rift"]);
      assert.equal(await text(d(), "game-changers"), "1 Game Changer");
      assert.equal(await d().findElements(By.css("#cards li.illegal")).then((r) => r.length), 0);

      await d().findElement(By.css("#format option[value=legacy]")).click();
      await eventually(d(), async () => (await badged()).length === 0);
      assert.equal(await d().findElement(By.id("game-changers")).isDisplayed(), false);
    });

    test("the $ button shows the deck's estimated cost at the chosen store, and each row's price", async () => {
      const state = doranDeck();
      deckOf(state).sideboard!.push({ ...CHAPEL, id: "x-sb", name: "Negate", prices: { usd: 0.25, eur: 0.1, tix: 0.01 } });
      await reset(d(), state);
      // Prices stay hidden until asked for.
      assert.equal(await d().findElement(By.id("cost-row")).isDisplayed(), false);
      assert.equal((await d().findElements(By.css(".price"))).length, 0);
      await d().findElement(By.id("show-cost")).click();
      // Doran and the Chapel cost $1.50 each; Bolt's prices are not fetched yet.
      assert.equal(await text(d(), "cost"), "$3.00 · SB $0.25 (est.) · 1 unpriced");
      assert.equal(await d().findElement(By.css("#cost .estimate")).getAttribute("title"), "Values taken from Scryfall");
      const priceOn = async (name: string) =>
        (await d().findElement(By.xpath(`//li[.//span[@class="name"][normalize-space()="${name}"]]/span[@class="price"]`))).getText();
      assert.equal(await priceOn(DORAN.name), "$1.50");
      assert.equal(await priceOn(BOLT.name), "–");

      await d().findElement(By.css("#price-source option[value=eur]")).click();
      await eventually(d(), async () => (await text(d(), "cost")) === "€2.50 · SB €0.10 (est.) · 1 unpriced");
      // Doran and the Chapel have no MTGO price.
      await d().findElement(By.css("#price-source option[value=tix]")).click();
      await eventually(d(), async () => (await text(d(), "cost")) === "0.00 tix · SB 0.01 tix (est.) · 3 unpriced");

      // The choice is kept for the next time the deck view opens.
      await d().navigate().refresh();
      await d().sleep(800);
      assert.equal(await d().findElement(By.id("price-source")).getAttribute("value"), "tix");
      assert.equal(await d().findElement(By.id("cost-row")).isDisplayed(), true);

      await d().findElement(By.id("show-cost")).click();
      await eventually(d(), async () => (await d().findElements(By.css(".price"))).length === 0);
      assert.equal(await d().findElement(By.id("cost-row")).isDisplayed(), false);
    });

    test("the mana curve under the list counts the main deck's spells by mana value", async () => {
      const state = doranDeck();
      // The sideboard's spells and the lands stay off the curve.
      deckOf(state).sideboard!.push({ ...DORAN, id: "x-sb", name: "Sideboard Doran" });
      deckOf(state).cards.push({ ...DORAN, id: "x-7", name: "Big Spell", manaValue: 9, quantity: 2 });
      await reset(d(), state);
      const columns = async () =>
        Promise.all(
          (await d().findElements(By.css(".curve-column"))).map(async (c) => (await c.getText()).replace(/\s+/g, " ").trim()),
        );
      assert.deepEqual(await columns(), ["0", "1", "2", "1 3", "4", "5", "6", "2 7+"]);
      assert.equal(await text(d(), "curve-average"), "avg 7.00");

      await reset(d(), { activeDeckId: "d1", decks: [{ id: "d1", name: "Lands", cards: [CHAPEL], sideboard: [] }] });
      await d().sleep(300);
      assert.equal(await d().findElement(By.id("curve")).isDisplayed(), false);
    });

    test("purchase mode marks owned copies by click or long press and counts what is left to buy", async () => {
      await reset(d(), doranDeck());
      assert.equal((await d().findElements(By.css(".owned-ring"))).length, 0);
      await click(d(), d().findElement(By.id("buy-mode")));
      // Prices show while buying, even with $ off: Doran and the Chapel cost
      // $1.50 each, and the Bolts' prices are not fetched yet.
      assert.equal(await text(d(), "to-buy"), "4 to buy · $3.00 (est.)");
      assert.equal(await d().findElement(By.id("show-cost")).isEnabled(), false);
      const ring = () =>
        d().findElement(By.xpath(`//li[.//span[@class="name"][normalize-space()="${BOLT.name}"]]/button[contains(@class,"owned-ring")]`));
      const owned = async () => deckOf((await stored(d())).deckfall).cards.find((c) => c.name === BOLT.name)?.owned;

      // Each click marks one more of the two Bolts, then none again.
      await click(d(), await ring());
      assert.equal(await (await ring()).getText(), "1/2");
      await click(d(), await ring());
      assert.equal(await (await ring()).getText(), "✓");
      assert.equal(await owned(), 2);
      assert.equal(await text(d(), "to-buy"), "2 to buy · $3.00 (est.)");
      await click(d(), await ring());
      assert.equal(await owned(), 0);

      // Holding marks every copy at once, without the click that ends the press.
      await d().actions().move({ origin: await ring() }).press().pause(800).release().perform();
      await d().sleep(400);
      assert.equal(await owned(), 2);

      // Rows price the copies left to buy: none for the owned Bolts, both Dorans.
      const priceOn = async (name: string) =>
        (await d().findElement(By.xpath(`//li[.//span[@class="name"][normalize-space()="${name}"]]/span[@class="price"]`))).getText();
      await click(d(), await rowButton(d(), DORAN.name, "+"));
      assert.equal(await priceOn(BOLT.name), "");
      assert.equal(await priceOn(DORAN.name), "$3.00");

      // In the side panel the list keeps filling the pane.
      await browser.openDeckView("?panel");
      const listWidth = () => d().executeScript<number>(`return document.getElementById("cards").offsetWidth;`);
      const buying = await listWidth();
      await click(d(), d().findElement(By.id("buy-mode")));
      assert.equal(buying, await listWidth()); // the same width with the mode off
      await click(d(), d().findElement(By.id("buy-mode")));

      // Hide owned drops the Bolts and keeps the rest.
      await click(d(), d().findElement(By.id("hide-owned")));
      assert.ok(!(await listText(d())).includes(BOLT.name));
      assert.match(await listText(d()), new RegExp(DORAN.name));
    });

    test("resting on a card name shows its image", async () => {
      await reset(d(), doranDeck());
      const name = d().findElement(By.xpath(`//span[@class="name"]/*[normalize-space()="${BOLT.name}"]`));
      await d().executeScript(`arguments[0].scrollIntoView({ block: "center" });`, name);
      await d().actions().move({ origin: name, x: -10 }).pause(50).move({ origin: name }).perform();
      const preview = d().findElement(By.id("preview"));
      await d().wait(until.elementIsVisible(preview), 2_000);
      assert.match((await preview.getAttribute("src")) ?? "", new RegExp(`${BOLT.id}\\.jpg$`));
      await d().actions().move({ x: 1, y: 1 }).perform();
    });

    test("decks are created from the dialog, renamed, and deleted", async () => {
      await reset(d(), doranDeck());
      await d().findElement(By.id("new-deck")).click();
      await d().findElement(By.id("new-deck-name")).sendKeys("Second", Key.ENTER);
      await d().sleep(400);
      let state = (await stored(d())).deckfall;
      assert.equal(deckOf(state).name, "Second");

      await d().findElement(By.id("rename-deck")).click();
      const rename = d().findElement(By.id("rename-input"));
      await rename.clear();
      await rename.sendKeys("Renamed", Key.ENTER);
      await d().sleep(400);
      assert.equal(deckOf((await stored(d())).deckfall).name, "Renamed");

      // Deleting asks nothing; the undo bar offers the deck back.
      await click(d(), d().findElement(By.id("delete-deck")));
      assert.match(await text(d(), "undo"), /^Deleted "Renamed" \(0 cards\)/);
      state = (await stored(d())).deckfall;
      assert.deepEqual(
        state.decks.map((deck) => deck.name),
        ["Doran"],
      );
      assert.equal(state.activeDeckId, "d1");
    });

    test("a deleted deck comes back with Undo or U, even after the deck view closes", async () => {
      const state = doranDeck();
      state.decks.unshift({ id: "d0", name: "First", cards: [], sideboard: [] });
      await reset(d(), state);
      const decks = async () => {
        const saved = (await stored(d())).deckfall;
        return { names: saved.decks.map((deck) => deck.name), active: deckOf(saved).name };
      };

      await click(d(), d().findElement(By.id("delete-deck")));
      assert.match(await text(d(), "undo"), /^Deleted "Doran" \(4 cards\)/);
      assert.deepEqual(await decks(), { names: ["First"], active: "First" });
      await click(d(), d().findElement(By.id("undo-button")));
      assert.deepEqual(await decks(), { names: ["First", "Doran"], active: "Doran" });

      // Remove a card, then delete the deck: undo brings back the deck first,
      // then the card, latest first.
      await click(d(), await rowButton(d(), CHAPEL.name, "×"));
      await click(d(), d().findElement(By.id("delete-deck")));
      await d().actions().sendKeys("u").perform();
      await d().sleep(400);
      assert.deepEqual(await decks(), { names: ["First", "Doran"], active: "Doran" });
      assert.ok(!(await listText(d())).includes(CHAPEL.name));
      await d().actions().sendKeys("u").perform();
      await d().sleep(400);
      assert.match(await listText(d()), new RegExp(CHAPEL.name));

      // Closing the popup forgets card removals but not the deleted deck.
      await click(d(), d().findElement(By.id("delete-deck")));
      await d().navigate().refresh();
      await d().sleep(800);
      assert.equal(await d().findElement(By.id("undo")).isDisplayed(), false);
      await d().actions().sendKeys("u").perform();
      await d().sleep(400);
      assert.deepEqual(await decks(), { names: ["First", "Doran"], active: "Doran" });
    });

    test("import looks cards up on Scryfall, keeps the sideboard, and names cards it cannot find", async () => {
      await reset(d(), null);
      await d().findElement(By.id("import-deck")).click();
      await d()
        .findElement(By.id("import-text"))
        .sendKeys("2 Lightning Bolt\n1 Llanowar Elves (M19) 314\n\nSideboard\n1 Negate\n1 Notacardatallzz");
      await d().findElement(By.id("import-name")).sendKeys("Imported");
      await d().findElement(By.css("#import-form button[type=submit]")).click();
      await eventually(d(), async () => (await text(d(), "import-status")).startsWith("Imported"));
      assert.match(
        await text(d(), "import-status"),
        /^Imported 3 cards and 1 in the sideboard into "Imported"\. Could not find: Notacardatallzz\./,
      );
      const deck = deckOf((await stored(d())).deckfall);
      assert.deepEqual(
        deck.cards.map((c) => [c.name, c.quantity, c.typeLine]),
        [
          ["Lightning Bolt", 2, "Instant"],
          ["Llanowar Elves", 1, "Creature — Elf Druid"],
        ],
      );
      assert.deepEqual(
        deck.sideboard?.map((c) => c.name),
        ["Negate"],
      );
    });

    test("Extend adds a pasted list's cards to the active deck", async () => {
      await reset(d(), doranDeck());
      await d().findElement(By.id("extend-deck")).click();
      assert.equal(await d().findElement(By.id("import-name")).isDisplayed(), false);
      assert.equal(await d().findElement(By.css("#import-form button[type=submit]")).getText(), 'Add to "Doran"');
      await d()
        .findElement(By.id("import-text"))
        .sendKeys("2 Lightning Bolt\n1 Llanowar Elves\n\nSideboard\n1 Negate\n1 Notacardatallzz");
      await d().findElement(By.css("#import-form button[type=submit]")).click();
      await eventually(d(), async () => (await text(d(), "import-status")).startsWith("Added"));
      assert.match(
        await text(d(), "import-status"),
        /^Added 3 cards and 1 in the sideboard to "Doran"\. Could not find: Notacardatallzz\./,
      );
      const state = (await stored(d())).deckfall;
      assert.equal(state.decks.length, 1);
      const deck = deckOf(state);
      assert.deepEqual(
        deck.cards.map((c) => [c.name, c.quantity]),
        [
          [BOLT.name, 4],
          [DORAN.name, 1],
          [CHAPEL.name, 1],
          ["Llanowar Elves", 1],
        ],
      );
      assert.deepEqual(
        deck.sideboard?.map((c) => [c.name, c.quantity]),
        [["Negate", 1]],
      );
      assert.equal(await d().findElement(By.id("import-form")).isDisplayed(), false);
    });

    test("a site's Add to Deckfall imports its list as a new deck of its format, commander included", async () => {
      await reset(d(), doranDeck());
      // What MTGGoldfish's button sends: its download, which sets the
      // commander apart after a blank line.
      const result = await d().executeAsyncScript(
        `chrome.runtime.sendMessage(arguments[0]).then(arguments[1]);`,
        { type: "import", name: "Marchesa", format: "commander", list: "1 Sol Ring\n2 Swamp\n1 Notacardatallzz\n\n1 Marchesa, the Black Rose\n" },
      );
      assert.deepEqual(result, { cards: 4, sideboard: 0, notFound: ["Notacardatallzz"] });
      const state = (await stored(d())).deckfall;
      const deck = deckOf(state);
      assert.equal(deck.name, "Marchesa");
      assert.equal(deck.format, "commander");
      assert.deepEqual(
        deck.cards.map((c) => [c.name, c.quantity]),
        [
          ["Sol Ring", 1],
          ["Swamp", 2],
          ["Marchesa, the Black Rose", 1],
        ],
      );
      assert.deepEqual(deck.sideboard, []);
      assert.equal(state.decks.length, 2); // the Doran deck stays
    });

    test("MTGGoldfish deck pages get an Add to Deckfall button that sends the page's list", async () => {
      // MTGGoldfish's bot check turns away WebDriver's browsers, so its
      // script runs on a copy of a deck page, with Deckfall's messaging faked.
      await d().get(pathToFileURL(path.join(import.meta.dirname, "fixtures/goldfish-deck.html")).href);
      await d().executeScript(`
        window.sent = [];
        Object.defineProperty(window, "chrome", { configurable: true, value: { runtime: {
          sendMessage: async (message) => (window.sent.push(message), { cards: 39, sideboard: 0, notFound: ["Phlage, Titan of Fire's Fury"] }),
        } } });`);
      await d().executeScript(fs.readFileSync(path.join(import.meta.dirname, `../../dist/${name}/goldfish.js`), "utf8"));

      // The site moves between pages with Turbo, which swaps the body, and
      // brings earlier pages back from copies holding dead clones of the buttons.
      await d().executeScript(`document.body.replaceWith(document.body.cloneNode(true));`);
      await d().sleep(200);

      // One button per toolbar, after the Download menu rather than in it.
      const buttons = await d().findElements(By.css(".deckfall-import"));
      assert.equal(buttons.length, 2);
      assert.equal((await d().findElements(By.css(".dropdown-menu .deckfall-import"))).length, 0);
      assert.equal(
        await d().executeScript(`return document.querySelector(".deckfall-import").previousElementSibling.className;`),
        "dropdown-menu",
      );

      await buttons[0]!.click();
      await eventually(d(), async () => (await buttons[0]!.getText()) === "Added to Deckfall");
      const sent = await d().executeScript<{ list: string }[]>(`return window.sent;`);
      // The commander is in the list already; the partner is not, so it leads.
      assert.deepEqual(sent, [
        {
          type: "import",
          name: "Marchesa Deck",
          format: "commander",
          list: "1 Tymna the Weaver\n1 Marchesa, the Black Rose\n35 Swamp\n1 Sol Ring\n1 Phlage, Titan of Fire's Fury",
        },
      ]);
      assert.equal(await buttons[0]!.isEnabled(), false);
      assert.match(
        await d().executeScript<string>(`return document.querySelector(".deckfall-import ~ [role=status]").textContent;`),
        /^Added "Marchesa Deck" to Deckfall: 39 cards\. Could not find: Phlage/,
      );

      // Without the hidden list, the button reads the Download link instead.
      await d().navigate().refresh();
      await d().executeScript(`
        document.getElementById("deck_input_deck").remove();
        window.sent = []; window.fetched = [];
        window.fetch = async (url) => (window.fetched.push(url), new Response("4 Lightning Bolt\\n\\n1 Marchesa, the Black Rose\\n"));
        Object.defineProperty(window, "chrome", { configurable: true, value: { runtime: {
          sendMessage: async (message) => (window.sent.push(message), { cards: 5, sideboard: 0, notFound: [] }),
        } } });`);
      await d().executeScript(fs.readFileSync(path.join(import.meta.dirname, `../../dist/${name}/goldfish.js`), "utf8"));
      const fallback = await d().findElement(By.css(".deckfall-import"));
      await fallback.click();
      await eventually(d(), async () => (await fallback.getText()) === "Added to Deckfall");
      assert.deepEqual(await d().executeScript(`return window.fetched;`), ["/deck/download/8084199"]);
      assert.equal(
        (await d().executeScript<{ list: string }[]>(`return window.sent;`))[0]!.list,
        "4 Lightning Bolt\n\n1 Marchesa, the Black Rose\n",
      );
      await browser.openDeckView(); // the next tests start from the deck view
    });

    test("Scryfall's + and + SB buttons add the card, with details, to the active deck", async () => {
      await reset(d(), doranDeck());
      await d().get("https://scryfall.com/search?q=%21%22Doran%2C+Besieged+by+Time%22&unique=cards");
      const add = await d().wait(until.elementLocated(By.css(".deckfall-add[data-board=cards]")), 15_000);
      assert.equal(await add.getAttribute("title"), "Add to Doran");
      // The buttons sit over the card image, which can cover them for
      // WebDriver's own clicks, so click them as the page would.
      await d().executeScript(`arguments[0].click();`, add);
      await d().executeScript(`arguments[0].click();`, d().findElement(By.css(".deckfall-add[data-board=sideboard]")));
      await eventually(d(), async () => {
        const counts = await d().executeScript<string>(
          `return [...document.querySelectorAll(".deckfall-count")].map((e) => e.textContent).join(",");`,
        );
        return counts === "1,1";
      });

      await browser.openDeckView("?panel");
      assert.ok((await d().executeScript<string>(`return document.body.className;`)).includes("panel"));
      const deck = deckOf((await stored(d())).deckfall);
      const besieged = deck.cards.find((c) => c.name === "Doran, Besieged by Time");
      assert.equal(besieged?.manaValue, 4);
      assert.equal(besieged?.quantity, 1);
      assert.equal(deck.sideboard?.find((c) => c.name === "Doran, Besieged by Time")?.quantity, 1);
    });

    if (name === "chrome") {
      test("Chrome registers the side panel", async () => {
        await browser.openDeckView();
        const panel = await d().executeAsyncScript<chrome.sidePanel.PanelOptions>(
          `chrome.sidePanel.getOptions({}).then(arguments[0]);`,
        );
        assert.deepEqual(panel, { enabled: true, path: "popup.html?panel" });
      });
    }
  });
}

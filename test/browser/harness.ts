// Starts Firefox or Chrome with the built extension (dist/firefox or
// dist/chrome) through Selenium, and gives the tests one way to open the deck
// view, set and read the saved decks, and find things on the page in either
// browser. Selenium Manager downloads the drivers, and Chrome for Testing,
// since branded Chrome no longer loads unpacked extensions from the command
// line.
//
// Set HEADED=1 to watch the browsers instead of running them headless.

import path from "node:path";
import { Builder, By, type WebDriver, type WebElement } from "selenium-webdriver";
import chrome from "selenium-webdriver/chrome.js";
import firefox from "selenium-webdriver/firefox.js";
import type { State } from "../../src/deck.ts";

export type BrowserName = "firefox" | "chrome";

const ROOT = path.resolve(import.meta.dirname, "../..");
const headless = !process.env.HEADED;

// Firefox names the extension's pages by a random id unless told one.
const FIREFOX_ID = "deckfall@jmg-duarte";
const FIREFOX_UUID = "0b3e9d55-6f3a-4f53-9a8e-0f1c2d3e4f50";

export interface Browser {
  name: BrowserName;
  driver: WebDriver;
  // Opens the deck view in a new tab and switches to it; "?panel" opens the
  // side panel's layout.
  openDeckView(query?: string): Promise<void>;
  quit(): Promise<void>;
}

async function startFirefox(): Promise<Browser> {
  const options = new firefox.Options().setPreference(
    "extensions.webextensions.uuids",
    JSON.stringify({ [FIREFOX_ID]: FIREFOX_UUID }),
  );
  if (headless) options.addArguments("-headless");
  // Opening extension pages takes the browser's own context, which geckodriver
  // only allows with this flag.
  const service = new firefox.ServiceBuilder().addArguments("--allow-system-access");
  const driver = await new Builder().forBrowser("firefox").setFirefoxOptions(options).setFirefoxService(service).build();
  await (driver as firefox.Driver).installAddon(path.join(ROOT, "dist/firefox"), true);
  await driver.get("about:blank");

  return {
    name: "firefox",
    driver,
    async openDeckView(query = "") {
      // Firefox does not let WebDriver navigate a page to an extension's URL,
      // so the browser's own context opens it as a tab.
      const ff = driver as firefox.Driver;
      await ff.setContext(firefox.Context.CHROME);
      await driver.executeScript(
        `gBrowser.selectedTab = gBrowser.addTab(arguments[0], {
          triggeringPrincipal: Services.scriptSecurityManager.getSystemPrincipal(),
        });`,
        `moz-extension://${FIREFOX_UUID}/popup.html${query}`,
      );
      await ff.setContext(firefox.Context.CONTENT);
      await driver.switchTo().window((await driver.getAllWindowHandles()).at(-1)!);
      await waitForDeckView(driver);
    },
    quit: () => driver.quit(),
  };
}

async function startChrome(): Promise<Browser> {
  const extension = path.join(ROOT, "dist/chrome");
  const options = new chrome.Options();
  options.addArguments(
    `--load-extension=${extension}`,
    `--disable-extensions-except=${extension}`,
    "--disable-features=DisableLoadExtensionCommandLineSwitch",
    "--window-size=1280,900",
  );
  if (headless) options.addArguments("--headless=new");
  options.setBrowserVersion("stable");
  const driver = await new Builder().forBrowser("chrome").setChromeOptions(options).build();

  // Chrome derives the extension's id from its folder, so read it from
  // chrome://extensions.
  await driver.get("chrome://extensions");
  const id = await driver.wait(
    () =>
      driver.executeScript<string | undefined>(
        `return document.querySelector("extensions-manager")?.shadowRoot
          ?.querySelector("extensions-item-list")?.shadowRoot
          ?.querySelector("extensions-item")?.id;`,
      ),
    10_000,
  );

  return {
    name: "chrome",
    driver,
    async openDeckView(query = "") {
      await driver.switchTo().newWindow("tab");
      await driver.get(`chrome-extension://${id}/popup.html${query}`);
      await waitForDeckView(driver);
    },
    quit: () => driver.quit(),
  };
}

export function start(name: BrowserName): Promise<Browser> {
  return name === "firefox" ? startFirefox() : startChrome();
}

// The deck view renders once it has read the saved state. A tab Firefox has
// just opened may not hold the page yet, so a missing summary means wait.
async function waitForDeckView(driver: WebDriver) {
  await driver.wait(async () => {
    const summary = await driver.findElements(By.id("summary"));
    return summary.length > 0 && (await summary[0]!.getText()) !== "";
  }, 10_000);
}

// These run in an extension page, the only place that can reach its storage.
// Firefox also answers to chrome.*, so one script serves both browsers.

// Replaces everything saved, clears the view's sort preferences, and reloads
// the page so the deck view starts fresh.
export async function reset(driver: WebDriver, state: State | null) {
  await driver.executeAsyncScript(
    `const [state, done] = arguments;
    localStorage.clear();
    chrome.storage.local.clear()
      .then(() => state && chrome.storage.local.set({ deckfall: state }))
      .then(done);`,
    state,
  );
  await driver.navigate().refresh();
  await waitForDeckView(driver);
}

export function stored(driver: WebDriver): Promise<Record<string, unknown> & { deckfall: State }> {
  return driver.executeAsyncScript(`chrome.storage.local.get(null).then(arguments[0]);`);
}

export function sendMessage(driver: WebDriver, message: string) {
  return driver.executeScript(`chrome.runtime.sendMessage(arguments[0]);`, message);
}

// The card list as one line, such as "CREATURES | 1 | 1× | Doran, … | ↓ | + | − | ×".
export async function listText(driver: WebDriver) {
  return (await driver.findElement(By.id("cards")).getText()).replace(/\n/g, " | ");
}

export function text(driver: WebDriver, id: string) {
  return driver.findElement(By.id(id)).getText();
}

// A button on the row of a card, by the button's label, such as "+" or "↓".
// With a board, only that board's row: main deck rows come first.
export async function rowButton(driver: WebDriver, cardName: string, label: string, board: "cards" | "sideboard" = "cards") {
  const rows = await driver.findElements(
    By.xpath(`//li[.//span[@class="name"][normalize-space()="${cardName}"]]/button[normalize-space()="${label}"]`),
  );
  const button = board === "cards" ? rows[0] : rows.at(-1);
  if (!button) throw new Error(`no ${label} button on the ${cardName} row`);
  return button;
}

// Clicks and waits for the click's change to reach storage and the page.
export async function click(driver: WebDriver, element: WebElement) {
  await element.click();
  await driver.sleep(400);
}

// Waits until check returns true, retrying while the background fetch or
// Scryfall answers.
export async function eventually(driver: WebDriver, check: () => Promise<boolean>, timeout = 15_000) {
  await driver.wait(async () => {
    try {
      return await check();
    } catch {
      return false;
    }
  }, timeout);
}

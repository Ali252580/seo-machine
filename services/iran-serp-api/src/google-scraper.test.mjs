import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { test } from "node:test";
import { createGoogleScraper } from "./google-scraper.mjs";

await test("closes failed contexts and relaunches after a Chromium disconnect", async () => {
  /** @type {EventEmitter[]} */
  const browsers = [];
  /** @type {import("@playwright/test").BrowserContextOptions[]} */
  const contextOptions = [];
  let closedContexts = 0;
  const scraper = createGoogleScraper(async () => {
    const browser = new EventEmitter();
    /** @param {import("@playwright/test").BrowserContextOptions} options */
    browser.newContext = async (options) => {
      contextOptions.push(options);
      return {
        async addCookies() {
          throw new Error("Context setup failed");
        },
        async close() {
          closedContexts += 1;
        },
      };
    };
    browsers.push(browser);
    return browser;
  });
  const search = { query: "سئو", language: "fa", device: "desktop", depth: 10 };

  await assert.rejects(scraper.scrapeGoogle(search), /Context setup failed/);
  assert.equal(contextOptions[0].isMobile, false);
  assert.equal(contextOptions[0].hasTouch, false);
  assert.equal(closedContexts, 1);
  browsers[0].emit("disconnected");

  await assert.rejects(
    scraper.scrapeGoogle({ ...search, device: "mobile" }),
    /Context setup failed/,
  );
  assert.equal(contextOptions[1].isMobile, true);
  assert.equal(contextOptions[1].hasTouch, true);
  assert.equal(browsers.length, 2);
  assert.equal(closedContexts, 2);
});

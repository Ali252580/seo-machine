import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { test } from "node:test";
import { createGoogleScraper } from "./google-scraper.mjs";

test("closes failed contexts and relaunches after a Chromium disconnect", async () => {
  const browsers = [];
  let closedContexts = 0;
  const scraper = createGoogleScraper(async () => {
    const browser = new EventEmitter();
    browser.newContext = async () => ({
      async addCookies() {
        throw new Error("Context setup failed");
      },
      async close() {
        closedContexts += 1;
      },
    });
    browsers.push(browser);
    return browser;
  });
  const search = { query: "سئو", language: "fa", device: "desktop", depth: 10 };

  await assert.rejects(scraper.scrapeGoogle(search), /Context setup failed/);
  assert.equal(closedContexts, 1);
  browsers[0].emit("disconnected");

  await assert.rejects(scraper.scrapeGoogle(search), /Context setup failed/);
  assert.equal(browsers.length, 2);
  assert.equal(closedContexts, 2);
});

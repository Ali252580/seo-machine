import { chromium } from "playwright";
import { config } from "./config.mjs";
import { createGoogleScraper } from "./google-scraper.mjs";
import { createSearchServer } from "./search-server.mjs";

const { closeBrowser, scrapeGoogle } = createGoogleScraper(() =>
  chromium.launch({
    headless: true,
    args: ["--disable-dev-shm-usage", "--no-sandbox"],
    proxy: config.proxy,
    timeout: 15_000,
  }),
);

const server = createSearchServer(config.serviceSecret, scrapeGoogle);
server.listen(config.port, "0.0.0.0", () => {
  console.log(`Iran SERP API listening on ${config.port}`);
});

function shutdown() {
  if (!server.listening) return;
  server.close(() => {
    void closeBrowser().catch((error) => {
      console.error("Could not close the search browser", error);
      process.exitCode = 1;
    });
  });
}

process.once("SIGINT", shutdown);
process.once("SIGTERM", shutdown);

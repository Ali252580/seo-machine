import { GoogleChallengeError, validatePage } from "./search-policy.mjs";

const SEARCH_TIMEOUT_MS = 40_000;

/**
 * @typedef {import("@playwright/test").Browser} Browser
 * @typedef {ReturnType<typeof import("./search-policy.mjs").validateInput>} SearchInput
 */

/**
 * The standalone service installs Playwright independently of the app.
 * @param {unknown} mod
 * @returns {mod is Pick<typeof import("@playwright/test"), "chromium">}
 */
function hasChromium(mod) {
  return (
    !!mod &&
    typeof mod === "object" &&
    "chromium" in mod &&
    !!mod.chromium &&
    typeof mod.chromium === "object" &&
    "launch" in mod.chromium &&
    typeof mod.chromium.launch === "function"
  );
}

export async function loadChromium() {
  /** @type {unknown} */
  const runtime = await import("playwright");
  if (!hasChromium(runtime))
    throw new Error("Missing Playwright Chromium runtime");
  return runtime.chromium;
}

/** @param {() => Promise<Browser>} launchBrowser */
export function createGoogleScraper(launchBrowser) {
  /** @type {Promise<Browser> | undefined} */
  let browserPromise;

  function getBrowser() {
    if (browserPromise) return browserPromise;
    const pending = launchBrowser()
      .then((browser) => {
        browser.once("disconnected", () => {
          if (browserPromise === pending) browserPromise = undefined;
        });
        return browser;
      })
      .catch((error) => {
        if (browserPromise === pending) browserPromise = undefined;
        throw error;
      });
    browserPromise = pending;
    return pending;
  }

  return {
    /** @param {SearchInput} input */
    async scrapeGoogle(input) {
      const deadline = Date.now() + SEARCH_TIMEOUT_MS;
      return scrapeWithBrowser(await getBrowser(), input, deadline);
    },
    async closeBrowser() {
      if (browserPromise) await (await browserPromise).close();
    },
  };
}

/**
 * Scrapes Google result pages from a browser located in Iran.
 * @param {Browser} browser
 * @param {SearchInput} input
 * @param {number} deadline
 */
async function scrapeWithBrowser(
  browser,
  { query, language, device, depth },
  deadline,
) {
  const mobile = device === "mobile";
  const context = await browser.newContext({
    locale: language === "fa" ? "fa-IR" : language,
    timezoneId: "Asia/Tehran",
    geolocation: { latitude: 35.69439, longitude: 51.42151 },
    permissions: ["geolocation"],
    isMobile: mobile,
    hasTouch: mobile,
    viewport: mobile
      ? { width: 390, height: 844 }
      : { width: 1365, height: 900 },
    userAgent: mobile
      ? "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Mobile Safari/537.36"
      : "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36",
    extraHTTPHeaders: {
      "Accept-Language": `${language || "fa"},fa;q=0.9,en;q=0.7`,
    },
  });
  const organicResults = [];
  const seen = new Set();
  const features = new Set(["organic"]);
  let pagesUsed = 0;
  /** @type {Promise<void>|undefined} */
  let contextClose;
  const closeContext = () => (contextClose ??= context.close());
  const timer = setTimeout(
    () => {
      void closeContext().catch(() => {});
    },
    Math.max(0, deadline - Date.now()),
  );

  try {
    if (Date.now() >= deadline) throw new Error("Search deadline exceeded");
    await context.addCookies([
      { name: "CONSENT", value: "YES+cb", domain: ".google.com", path: "/" },
    ]);
    const page = await context.newPage();

    for (let start = 0; start < depth; start += 10) {
      const url = new URL("https://www.google.com/search");
      url.searchParams.set("q", query);
      url.searchParams.set("hl", language || "fa");
      url.searchParams.set("gl", "ir");
      url.searchParams.set("num", "10");
      url.searchParams.set("start", String(start));
      url.searchParams.set("pws", "0");
      url.searchParams.set("filter", "0");

      const remaining = deadline - Date.now();
      if (remaining <= 0) throw new Error("Search deadline exceeded");
      const response = await page.goto(url.toString(), {
        waitUntil: "domcontentloaded",
        timeout: remaining,
      });
      pagesUsed += 1;
      const blocked = await page
        .locator("#captcha-form, form[action*='sorry']")
        .count();
      if (blocked || new URL(page.url()).pathname.startsWith("/sorry")) {
        throw new GoogleChallengeError();
      }
      if (!response?.ok()) {
        throw new Error(
          `Google search returned HTTP ${response?.status() ?? "unknown"}`,
        );
      }

      const pageData = await page.evaluate(() => {
        const rows = [];
        for (const anchor of document.querySelectorAll("#search a")) {
          if (!(anchor instanceof HTMLAnchorElement)) continue;
          const heading = anchor.querySelector("h3");
          if (!heading || !anchor.href) continue;
          if (anchor.closest("[data-text-ad], #tads, #bottomads")) continue;
          if (!/^https?:/.test(anchor.href)) continue;
          rows.push({
            title: heading.textContent?.trim() || "",
            link: anchor.href,
          });
        }
        return {
          rows,
          ads: document.querySelectorAll("[data-text-ad], [data-rw]").length,
          shopping: document.querySelectorAll("[data-docid][data-pcu]").length,
          local: document.querySelectorAll("[data-local-attribute], [data-cid]")
            .length,
          questions: document.querySelectorAll("[jsname='Cpkphb']").length,
        };
      });

      if (pageData.ads) features.add("ads");
      if (pageData.shopping) features.add("shopping");
      if (pageData.local) features.add("local");
      if (pageData.questions) features.add("people_also_ask");

      let newRows = 0;
      for (const row of pageData.rows) {
        if (seen.has(row.link)) continue;
        seen.add(row.link);
        organicResults.push({
          position: organicResults.length + 1,
          title: row.title,
          link: row.link,
        });
        newRows += 1;
        if (organicResults.length >= depth) break;
      }
      validatePage({
        status: response.status(),
        blocked: false,
        rows: pageData.rows.length,
        newRows,
      });
      if (organicResults.length >= depth) break;
    }
    if (Date.now() >= deadline) throw new Error("Search deadline exceeded");
  } finally {
    clearTimeout(timer);
    await closeContext();
  }

  return {
    search_metadata: {
      status: "Success",
      checked_at: new Date().toISOString(),
      location: "Tehran,Tehran Province,Iran",
    },
    search_information: {},
    organic_results: organicResults,
    serp_features: [...features],
    pages_used: pagesUsed,
  };
}

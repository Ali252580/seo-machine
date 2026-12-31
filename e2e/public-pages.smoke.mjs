import { createServer } from "node:http";
import { readFileSync, existsSync } from "node:fs";
import { resolve, extname, sep } from "node:path";
import { chromium } from "@playwright/test";

Object.assign(process.env, {
  VERCEL: "1",
  AUTH_MODE: "hosted",
  DATABASE_PROVIDER: "postgres",
  DATABASE_URL: "postgresql://localhost:1/qa",
  BETTER_AUTH_URL: "http://localhost",
  BETTER_AUTH_SECRET:
    "temporary-local-test-secret-no-account-data-" + "x".repeat(20),
});
// Use the built server with a stubbed signed-out session and no remote browser requests.
/** @type {unknown} */
const built =
  await import("../.vercel/output/functions/__server.func/index.mjs");
/** @param {unknown} value
 * @returns {value is {default: {fetch(req: Request, context: {waitUntil: () => void}): Promise<Response>}}}
 */
function isServerBundle(value) {
  return (
    typeof value === "object" &&
    value !== null &&
    "default" in value &&
    typeof value.default === "object" &&
    value.default !== null &&
    "fetch" in value.default &&
    typeof value.default.fetch === "function"
  );
}
if (!isServerBundle(built)) throw Error("Build the Vercel server first");
const app = built.default;
const root = resolve(".vercel/output/static");
const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url, origin);
    const path = resolve(root, "." + url.pathname);
    if (url.pathname.startsWith("/api/")) {
      res.writeHead(200, { "content-type": "application/json" });
      res.end("null");
      return;
    }
    if (
      url.pathname !== "/" &&
      path.startsWith(root + sep) &&
      existsSync(path) &&
      extname(path)
    ) {
      const type = {
        ".js": "text/javascript",
        ".css": "text/css",
        ".woff": "font/woff",
        ".woff2": "font/woff2",
        ".svg": "image/svg+xml",
        ".png": "image/png",
        ".webmanifest": "application/json",
      }[extname(path)];
      res.writeHead(200, {
        "content-type": type ?? "application/octet-stream",
      });
      res.end(readFileSync(path));
      return;
    }
    const r = await app.fetch(
      new Request(url, {
        headers: { accept: req.headers.accept || "text/html", host: url.host },
      }),
      { waitUntil: () => {} },
    );
    const headers = Object.fromEntries(r.headers.entries());
    res.writeHead(r.status, headers);
    res.end(Buffer.from(await r.arrayBuffer()));
  } catch (e) {
    console.error(e.message);
    res.writeHead(500);
    res.end("ERR");
  }
});
await new Promise((r) => server.listen(0, "localhost", r));
const origin = "http://localhost:" + server.address().port;
process.env.BETTER_AUTH_URL = origin;
const routes = [
  "/",
  "/privacy",
  "/terms-and-conditions",
  "/sign-in",
  "/sign-up",
];
const issues = [];
/** @param {boolean | undefined} test @param {unknown[]} name */
const check = (test, ...name) => {
  if (!test) {
    console.log("FAIL", ...name);
    issues.push(name);
  }
};
/** @param {import("@playwright/test").Page} page @param {number} width @param {number} height */
async function checkHome(page, width, height) {
  for (let i = 0; i < 3; i++) {
    await page.locator(".seo-preview-tabs button").nth(i).click();
    const info = await page.evaluate(() => {
      const w = document.querySelector(".seo-table-scroll");
      return [
        w.scrollWidth - w.clientWidth,
        [...w.querySelectorAll("td,th")]
          .filter((n) => n.scrollWidth > n.clientWidth + 1)
          .map((x) => x.textContent),
        document.querySelector("table").getBoundingClientRect().width,
      ];
    });
    check(
      info[0] < 2 && info[1].length === 0 && info[2] <= width,
      "table",
      width,
      i,
      info,
    );
  }
  const cta = page.locator(".seo-final-cta a").first();
  await cta.scrollIntoViewIfNeeded();
  check(
    await cta.evaluate((el) => {
      const r = el.getBoundingClientRect();
      return [0.1, 0.5, 0.9].every((x) =>
        el.contains(
          document.elementFromPoint(
            r.left + r.width * x,
            r.top + r.height * 0.5,
          ),
        ),
      );
    }),
    "CTA",
    width,
  );
  if (width <= 850) {
    await page.locator(".seo-home").evaluate((el) => (el.scrollTop = 0));
    const menu = page.locator(".seo-mobile-nav summary");
    await menu.click();
    const last = page.locator(".seo-mobile-nav nav a").last();
    for (let j = 0; j < 5; j++) await page.keyboard.press("Tab");
    await last.scrollIntoViewIfNeeded();
    check(
      await last.evaluate(
        (el) =>
          el === document.activeElement &&
          el.getBoundingClientRect().bottom <= innerHeight + 1,
      ),
      "last link",
      width,
      height,
    );
    await page.keyboard.press("Escape");
    check(
      await menu.evaluate(
        (el) => document.activeElement === el && !el.parentElement.open,
      ),
      "escape",
      width,
    );
  }
}

let browser;
try {
  for (const path of [...routes, "/robots.txt", "/sitemap.xml"]) {
    const res = await fetch(origin + path, {
      headers: { accept: "text/html" },
    });
    const text = await res.text();
    console.log(path, res.status);
    check(res.ok, "http", path);
    if (routes.includes(path)) {
      check(
        text.includes("<h1") && text.includes("<main"),
        "missing server body",
        path,
      );
      check(
        text.includes('rel="canonical"') === !path.startsWith("/sign-"),
        "canonical",
        path,
      );
    } else if (path === "/sitemap.xml")
      check(
        text.match(/<loc>/g)?.length === 3 && !text.includes("/sign-in"),
        "sitemap",
      );
    else
      check(
        text.includes("Sitemap:") && text.includes("/sitemap.xml"),
        "robots",
      );
  }
  if (issues.length) throw Error("Check SSR");
  browser = await chromium.launch({ channel: "chrome", headless: true });
  const noJs = await browser.newContext({
    javaScriptEnabled: false,
    viewport: { width: 320, height: 568 },
  });
  await noJs.route("**/*", (route) =>
    route
      .request()
      .url()
      .startsWith(origin + "/")
      ? route.continue()
      : route.abort(),
  );
  const plain = await noJs.newPage();
  const titles = new Set();
  for (const path of routes) {
    await plain.goto(origin + path);
    titles.add(await plain.title());
    check(await plain.locator("main h1").first().isVisible(), "no JS", path);
    if (path.startsWith("/sign-"))
      check(
        (
          await plain.locator("meta[name=robots]").getAttribute("content")
        )?.includes("noindex"),
        "auth indexing",
        path,
      );
    else
      check(
        (await plain.locator('link[rel="canonical"]').count()) === 1,
        "canonical count",
        path,
      );
    if (path === "/")
      check(
        await plain.locator(".seo-final-cta a").first().isVisible(),
        "CTA without JS",
      );
  }
  check(titles.size === routes.length, "page titles");
  console.log("no JS checks complete");
  await noJs.close();
  const context = await browser.newContext({ reducedMotion: "reduce" });
  await context.route("**/*", (route) =>
    route
      .request()
      .url()
      .startsWith(origin + "/")
      ? route.continue()
      : route.abort(),
  );
  const page = await context.newPage();
  page.setDefaultTimeout(15000);
  page.on("pageerror", (e) => check(false, "js", e.message.slice(0, 150)));
  const sizes = [
    [320, 568],
    [360, 800],
    [375, 812],
    [390, 844],
    [430, 932],
    [768, 1024],
    [844, 390],
    [1366, 768],
    [620, 280],
    [580, 320],
  ];
  for (const path of routes) {
    await page.goto(origin + path, { waitUntil: "networkidle" });
    await page.locator("main h1").first().waitFor();
    for (const [width, height] of sizes) {
      await page.setViewportSize({ width, height });
      await page.evaluate(() => document.fonts.ready);
      const layout = await page.evaluate(() => {
        const main = document.querySelector("main");
        const heads = [...document.querySelectorAll("h1,h2,h3,h4")].map((h) =>
          Number(h.tagName[1]),
        );
        const links = [...document.querySelectorAll("footer a")]
          .filter((a) => a.offsetHeight && a.offsetHeight < 43)
          .map((a) => a.textContent);
        return [
          main.scrollWidth - main.clientWidth,
          document.documentElement.scrollWidth - innerWidth,
          heads.filter((h) => h === 1).length,
          heads.some((h, i) => h - (heads[i - 1] || 0) > 1),
          links,
        ];
      });
      check(
        layout[0] <= 1 &&
          layout[1] <= 1 &&
          layout[2] === 1 &&
          !layout[3] &&
          !layout[4].length,
        path,
        width,
        layout,
      );
      if (path === "/") await checkHome(page, width, height);
    }
    console.log("layout done", path);
    if (process.env.AXE_SCRIPT) {
      await page.addScriptTag({ path: process.env.AXE_SCRIPT });
      for (const theme of ["light", "dark"]) {
        await page.setViewportSize({ width: 375, height: 812 });
        await page.emulateMedia({ colorScheme: theme });
        await page.evaluate(
          (t) =>
            document.documentElement.setAttribute(
              "data-theme",
              t === "dark" ? "openseo-dark" : "openseo",
            ),
          theme,
        );
        await page.waitForTimeout(320);
        const failures = await page.evaluate(async () => {
          /** @typedef {{id:string, nodes: {target: string[],failureSummary: string}[]}} Violation */
          /** @param {unknown} value
           * @returns {value is {run: (options: object) => Promise<{violations: Violation[]}>}}
           */
          // oxlint-disable-next-line unicorn/consistent-function-scoping -- Playwright serializes this callback into the browser.
          function hasAxe(value) {
            return (
              typeof value === "object" &&
              value !== null &&
              "run" in value &&
              typeof value.run === "function"
            );
          }
          /** @type {unknown} */
          const axe = window.axe;
          if (!hasAxe(axe)) throw Error("AXE_SCRIPT must load axe-core");
          const a = await axe.run({
            runOnly: {
              type: "tag",
              values: ["wcag2a", "wcag2aa", "wcag21aa", "best-practice"],
            },
          });
          return a.violations.map((x) => [
            x.id,
            x.nodes.length,
            x.nodes[0].target,
            x.nodes[0].failureSummary.slice(0, 140),
          ]);
        });
        check(!failures.length, "axe", theme, path, JSON.stringify(failures));
      }
    }
  }
  if (issues.length) throw Error("failures " + issues.length);
  console.log(
    "PASS: public routes, mobile layout and SSR",
    process.env.AXE_SCRIPT ? "with axe" : "without axe",
  );
} finally {
  if (browser) await browser.close();
  server.closeAllConnections();
  await new Promise((done) => server.close(done));
}
// The imported server bundle keeps background timers alive after the smoke test.
process.exit(0);

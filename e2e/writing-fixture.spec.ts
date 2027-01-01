import { test, expect } from "@playwright/test";
import { createServer, type ViteDevServer } from "vite";
import { resolve } from "node:path";
import tailwind from "@tailwindcss/vite";
let server: ViteDevServer;
test.beforeAll(async () => {
  server = await createServer({
    configFile: false,
    optimizeDeps: {
      include: [
        "react",
        "react/jsx-dev-runtime",
        "react-dom/client",
        "zod",
        "htmlparser2",
        "lucide-react",
        "remeda",
      ],
    },
    server: { host: "127.0.0.1", port: 3187, strictPort: true, hmr: false },
    resolve: { alias: { "@": resolve("src") } },
    esbuild: { jsx: "automatic" },
    plugins: [tailwind()],
    cacheDir: "node_modules/.article-fixture-vite",
  });
  await server.listen();
});
test.afterAll(async () => {
  await server?.close();
});
for (const width of [360, 390, 1280]) {
  test(
    "RTL article controls and output at " + width,
    async ({ page }, info) => {
      await page.setViewportSize({ width, height: 844 });
      const requests: string[] = [];
      await page.route("**/*", (route) => {
        const url = new URL(route.request().url());
        if (url.origin !== "http://127.0.0.1:3187") {
          requests.push(url.hostname);
          return route.abort();
        }
        if (url.pathname === "/writing")
          return route.fulfill({
            contentType: "text/html",
            body: '<!doctype html><html lang="fa" dir="rtl"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/src/client/styles/app.css"><body><div id="app"></div><script type="module" src="/e2e/fixtures/writingPreview.tsx"></script></body></html>',
          });
        return route.continue();
      });
      page.on("pageerror", (error) => console.error(error.message));
      page.on("response", (response) => {
        if (response.status() >= 400)
          console.error(response.status(), response.url());
      });
      await page.goto("http://127.0.0.1:3187/writing");
      await expect(page.locator("h1")).toHaveCount(1);
      const body = page.getByRole("textbox", {
        name: "متن مقاله",
        exact: true,
      });
      await expect(body.locator("h3")).toHaveCount(3);
      await expect(page.getByText(/۱٬۵۰۰ واژه/).first()).toBeVisible();
      const action = body.locator("aside");
      await expect(action.locator("a")).toHaveAttribute(
        "href",
        "https://garden.test/guide",
      );
      const fits = () =>
        page.evaluate(
          () => document.documentElement.scrollWidth <= window.innerWidth,
        );
      expect(await fits()).toBe(true);
      await action.evaluate((el) => el.scrollIntoView({ block: "center" }));
      await page.screenshot({
        path: info.outputPath("action-" + width + ".png"),
      });
      await page.getByText("ساختار و طول مقاله").click();
      await expect(page.getByLabel("حالت تحقیق")).toHaveValue("deep");
      await page
        .getByLabel("تعداد واژه", { exact: true })
        .selectOption("short");
      await page
        .getByLabel("پرسش‌های متداول", { exact: true })
        .selectOption("off");
      await page
        .getByLabel("دعوت به اقدام", { exact: true })
        .selectOption("custom");
      await page
        .getByLabel("متن دعوت به اقدام")
        .fill("معیارهای مهم خود را یادداشت کنید.");
      expect(await fits()).toBe(true);
      await page.evaluate(() => {
        document.documentElement.style.scrollBehavior = "auto";
        window.scrollTo(0, 0);
      });
      await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
      await page.screenshot({
        path: info.outputPath("settings-" + width + ".png"),
      });
      await page.reload();
      await page.getByText("ساختار و طول مقاله").click();
      await expect(page.getByLabel("تعداد واژه", { exact: true })).toHaveValue(
        "short",
      );
      await expect(page.getByLabel("متن دعوت به اقدام")).toHaveValue(
        "معیارهای مهم خود را یادداشت کنید.",
      );
      await expect(page.getByText(/تعداد واژه خارج/)).toBeVisible();
      await expect(body.locator("h3")).toHaveCount(3);
      expect(requests).toEqual([]);
    },
  );
}

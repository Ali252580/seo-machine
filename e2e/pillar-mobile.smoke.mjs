import { chromium } from "@playwright/test";
import { createServer } from "vite";
import tailwind from "@tailwindcss/vite";
import path from "node:path";
import assert from "node:assert/strict";

const fixture = `
import {createRoot} from "react-dom/client";
import {PillarGroupPreview} from "/src/client/features/content/PillarGroupPreview.tsx";
import "/src/client/styles/app.css";
const focus = {term:"روف گاردن پشت بام", impressions:548, position:6.09, clicks:5, ctr:0.01};
const members = ["طراحی روف گاردن پشت بام", "گاردن".repeat(30)].map((title,i)=>({
  page:{title,url:"https://garden.example/"+i}, reason:"عبارت مرتبط در سرچ کنسول و متن صفحه",
  insight:{total:focus,action:{focus,lowCtr:true},phrases:[{...focus,term:"garden".repeat(18)}]}
}));
createRoot(document.querySelector("main")).render(
  <article className="flex flex-wrap p-3 border">
    <div className="flex w-full min-w-0 gap-2 flex-wrap">
      <PillarGroupPreview members={members} groups={[]} onApprove={()=>{}}/>
    </div>
  </article>
);`;
const server = await createServer({
  configFile: false,
  optimizeDeps: {
    include: [
      "react",
      "react/jsx-dev-runtime",
      "react-dom/client",
      "lucide-react",
      "zod",
      "remeda",
    ],
  },
  cacheDir: ".vercel/pillar-smoke",
  server: { host: "127.0.0.1", port: 0, hmr: false },
  esbuild: { jsx: "automatic" },
  resolve: { alias: { "@": path.resolve("src") } },
  plugins: [
    tailwind(),
    {
      name: "pillar-preview",
      resolveId(id) {
        if (id === "/fixture.tsx") return id;
      },
      load(id) {
        if (id === "/fixture.tsx") return fixture;
      },
      configureServer(s) {
        s.middlewares.use((req, res, next) => {
          if (req.url !== "/") return next();
          res.setHeader("Content-Type", "text/html");
          res.end(
            '<!doctype html><html dir="rtl" lang="fa"><meta name="viewport" content="width=device-width, initial-scale=1"><main style="padding:28px"></main><script type="module" src="/fixture.tsx"></script></html>',
          );
        });
      },
    },
  ],
});
let browser;
try {
  await server.listen();
  browser = await chromium.launch({ channel: "chrome", headless: true });
  const page = await browser.newPage();
  page.on("pageerror", (error) => console.error(error));
  await page.goto(server.resolvedUrls.local[0]);
  await page.locator("legend").waitFor({ timeout: 10000 });
  await page.evaluate(() => document.fonts.ready);
  for (const width of [320, 375, 390, 620, 1280]) {
    await page.setViewportSize({ width, height: 800 });
    for (const open of [false, true]) {
      await page
        .locator("details")
        .evaluateAll(
          (nodes, value) => nodes.forEach((n) => (n.open = value)),
          open,
        );
      const overflow = await page
        .locator("article,fieldset,li,p,button,a span")
        .evaluateAll((nodes) =>
          nodes
            .filter((n) => n.scrollWidth > n.clientWidth + 1)
            .map((n) => n.tagName),
        );
      assert.deepEqual(
        overflow,
        [],
        `width=${width}, open=${open}: ${overflow.join(", ")}`,
      );
    }
  }
  console.log("Pillar preview fits all five widths");
} finally {
  await browser?.close();
  await server.close();
}

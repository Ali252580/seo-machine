import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
const item = z
  .object({ title: z.string(), url: z.string().url() })
  .passthrough();
export const replay = process.env.SEO_REPLAY
  ? z
      .object({
        group: z.object({ pillar: item, pages: z.array(item).min(1) }),
        html: z.string().min(100),
      })
      .parse(JSON.parse(readFileSync(process.env.SEO_REPLAY, "utf8")))
  : null;
/** @param {import("@playwright/test").Page} page @param {string} stage */
export async function inspect(page, stage) {
  await page.evaluate(() => document.fonts.ready);
  const overflow = await page.evaluate(() =>
    Array.from(document.querySelectorAll("main,section,button,div,header,form"))
      .filter(
        (el) =>
          el.clientWidth &&
          el.scrollWidth > el.clientWidth + 3 &&
          getComputedStyle(el).overflowX === "visible",
      )
      .map(
        (el) =>
          el.tagName +
          " " +
          el.className +
          " " +
          el.scrollWidth +
          "/" +
          el.clientWidth,
      ),
  );
  if (process.env.UI_CAPTURE)
    await page.screenshot({
      path: ".vercel/" + stage + "-" + page.viewportSize().width + ".png",
    });
  assert.deepEqual(overflow, [], stage + " " + overflow.join(","));
}
import { build } from "vite";
import tailwind from "@tailwindcss/vite";
import path from "node:path";
import { z } from "zod";

/** @param {Record<string,string>} fixtures @param {import("vite").Alias[]} aliases */
export async function renderWorkspace(fixtures, aliases) {
  const out = await build({
    configFile: false,
    publicDir: false,
    logLevel: "error",
    define: { "process.env.NODE_ENV": JSON.stringify("production") },
    build: {
      write: false,
      lib: { entry: "view.tsx", formats: ["iife"], name: "views" },
    },
    esbuild: { jsx: "automatic" },
    plugins: [
      tailwind(),
      {
        name: "offline",
        enforce: "pre",
        resolveId(id) {
          if (
            id === "view.tsx" ||
            id.replaceAll("\\", "/").endsWith("/view.tsx")
          )
            return path.resolve("view.tsx");
          if (Object.hasOwn(fixtures, id))
            return path.resolve("e2e/" + id.slice(1));
        },
        load(id) {
          if (id === path.resolve("view.tsx"))
            return fixtures["/app.tsx"].replaceAll('"/src/', '"@/');
          for (const [key, value] of Object.entries(fixtures))
            if (id === path.resolve("e2e/" + key.slice(1)))
              return {
                code:
                  value +
                  "\nexport const unavailable=new Proxy({}, {get:(_,key)=>()=>{throw Error(String(key))}})",
                syntheticNamedExports: "unavailable",
              };
        },
      },
    ],
    resolve: { alias: aliases },
  });
  const bundle = z.object({
    output: z.array(
      z.object({
        type: z.string(),
        fileName: z.string(),
        source: z.string().optional(),
        code: z.string().optional(),
      }),
    ),
  });
  const files = z.union([bundle, z.array(bundle)]).parse(out);
  const assets = (Array.isArray(files) ? files : [files]).flatMap(
    (b) => b.output,
  );
  const js = assets.find((a) => a.type === "chunk").code,
    css = assets.find((a) => a.fileName.endsWith(".css")).source;
  assert.ok(js && css);
  return async (/** @type {import("@playwright/test").Page} */ page) => {
    if (replay)
      await page.addInitScript((data) => {
        Object.assign(window, { replay: data });
      }, replay);
    await page.route("**/*", (route) => {
      const url = new URL(route.request().url());
      if (/^\/fonts\/[\w.-]+\.woff2?$/.test(url.pathname))
        return route.fulfill({ path: "public" + url.pathname });
      return route.request().url().startsWith("http://127.0.0.1/") &&
        route.request().isNavigationRequest()
        ? route.fulfill({
            contentType: "text/html",
            body:
              '<html lang="fa" dir="rtl"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><div id="root"></div><style>' +
              css +
              "</style><script>" +
              js.replaceAll("</script", "<\\/script") +
              "</script></html>",
          })
        : route.abort();
    });
    return "http://127.0.0.1/";
  };
}

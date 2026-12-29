import { createHash, randomBytes } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { setTimeout as delay } from "node:timers/promises";
import { createGoogleScraper, loadChromium } from "./google-scraper.mjs";
import {
  GoogleChallengeError,
  validateInput,
  isObject,
} from "./search-policy.mjs";

/**
 * @typedef {ReturnType<typeof validateInput>} Input
 * @typedef {{id:string,lease:string} & Record<string,unknown>} Job
 * @typedef {{organic_results:{position:number,link:string}[],search_metadata?:{checked_at:string}}} Evidence
 */

/**
 * @param {Job} job
 * @param {(input:Input)=>Promise<Evidence>} scrape
 */
export async function collect(job, scrape) {
  const { id, lease } = job;
  try {
    const input = validateInput({ ...job, country: "ir" });
    const response = await scrape(input);
    if (
      !response.organic_results?.length ||
      response.organic_results.some((row, i) => row.position !== i + 1)
    )
      return { id, lease, kind: "failed", code: "UNREADABLE" };
    if (!response.search_metadata) throw new Error("Missing search metadata");
    return {
      kind: "complete",
      id,
      lease,
      observedAt: response.search_metadata.checked_at,
      links: response.organic_results.map((r) => r.link),
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : "";
    const code =
      err instanceof GoogleChallengeError
        ? "GOOGLE_CHALLENGE"
        : /HTTP 429/.test(message)
          ? "GOOGLE_RATE_LIMIT"
          : /timeout|deadline/i.test(message)
            ? "TIMEOUT"
            : /verified|failed|HTTP/i.test(message)
              ? "UNREADABLE"
              : "BROWSER_ERROR";
    return { kind: "failed", id, lease, code };
  }
}
/** @param {unknown} result */
function readPoll(result) {
  if (!isObject(result)) throw new Error("Invalid poll result");
  const { job, pause } = result;
  if (!job) return { pause: typeof pause === "number" ? pause : 30 };
  if (
    !isObject(job) ||
    typeof job.id !== "string" ||
    typeof job.lease !== "string"
  )
    throw new Error("Invalid job lease");
  return { job: { ...job, id: job.id, lease: job.lease } };
}

async function run() {
  const project = process.env.RANK_PROJECT_ID;
  const url = new URL("/api/live-rank-worker", process.env.RANK_APP_ORIGIN);
  if (!project || url.protocol !== "https:" || url.username || url.password)
    throw Error("Check RANK_APP_ORIGIN and RANK_PROJECT_ID");
  const file = "/data/worker.key";
  if (!existsSync(file))
    writeFileSync(file, randomBytes(32).toString("hex"), {
      mode: 0o600,
      flag: "wx",
    });
  const token = readFileSync(file, "utf8").trim();
  const fingerprint = createHash("sha256").update(token).digest("hex");
  if (process.argv.includes("--fingerprint")) {
    console.log(fingerprint);
    return;
  }
  const chromium = await loadChromium();
  const scraper = createGoogleScraper(() =>
    chromium.launch({ headless: true, timeout: 15000 }),
  );
  /**
   * @param {unknown} message
   * @returns {Promise<unknown>}
   */
  const post = async (message) => {
    const res = await fetch(url, {
      method: "POST",
      redirect: "error",
      signal: AbortSignal.timeout(15000),
      headers: {
        "X-Project-Id": project,
        Authorization: "Bearer " + token,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(message),
    });
    if (!res.ok) throw Error("Server status " + res.status);
    /** @type {unknown} */
    const result = await res.json();
    return result;
  };
  let stopped = false;
  process.once("SIGTERM", () => {
    stopped = true;
    void scraper.closeBrowser();
  });
  let cooldown = 0;
  for (;;) {
    if (stopped) return;
    try {
      const { job, pause } = readPoll(await post({ kind: "poll" }));
      if (!job) {
        await delay(Math.min(45, Math.max(5, pause || 30)) * 1000);
        continue;
      }
      if (Date.now() < cooldown) {
        await post({
          kind: "failed",
          id: job.id,
          lease: job.lease,
          code: "GOOGLE_CHALLENGE",
        });
        await delay(45000);
        continue;
      }
      const output = await collect(job, (input) => scraper.scrapeGoogle(input));
      if (output.code === "GOOGLE_CHALLENGE") cooldown = Date.now() + 900000;
      await post(output);
      console.log("Search state", output.code ?? output.kind);
      await delay(8000);
    } catch {
      console.warn("Connection or pairing unavailable");
      await delay(30000);
    }
  }
}
if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url)
  await run();

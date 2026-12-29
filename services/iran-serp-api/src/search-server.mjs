import { createServer } from "node:http";
import {
  GoogleChallengeError,
  isAuthorized,
  validateInput,
} from "./search-policy.mjs";

const MAX_BODY_BYTES = 64 * 1024;
const MAX_ACTIVE_SEARCHES = 2;
const GOOGLE_CHALLENGE_COOLDOWN_MS = 15 * 60 * 1000;

/**
 * @param {import("node:http").ServerResponse} response
 * @param {number} status
 * @param {unknown} body
 */
function json(response, status, body) {
  response.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
  });
  response.end(JSON.stringify(body));
}

/**
 * @param {import("node:http").ServerResponse} response
 * @param {number} retryAfterMs
 */
function sendGoogleChallenge(response, retryAfterMs) {
  response.setHeader("Retry-After", String(Math.ceil(retryAfterMs / 1000)));
  return json(response, 503, {
    error_code: "GOOGLE_CHALLENGE",
    error: "Google verification required; searches are temporarily paused",
  });
}

/**
 * @param {import("node:http").IncomingMessage} request
 * @returns {Promise<unknown>}
 */
async function readJson(request) {
  const chunks = [];
  let size = 0;
  // Keep the connection alive long enough to reply when rejecting the body.
  for await (const chunk of request.iterator({ destroyOnReturn: false })) {
    if (!Buffer.isBuffer(chunk)) throw new Error("Expected request bytes");
    size += chunk.length;
    if (size > MAX_BODY_BYTES) throw new Error("Request body is too large");
    chunks.push(chunk);
  }
  /** @type {unknown} */
  const body = JSON.parse(Buffer.concat(chunks).toString("utf8"));
  return body;
}

/**
 * @param {string | undefined} secret
 * @param {(input: ReturnType<typeof validateInput>) => Promise<unknown>} search
 * @param {{now?:()=>number}} [options]
 */
export function createSearchServer(secret, search, { now = Date.now } = {}) {
  if (!secret) throw new Error("SERVICE_SECRET is required");
  let activeSearches = 0;
  let googleSearchPausedUntil = 0;

  return createServer(async (request, response) => {
    if (request.method === "GET" && request.url === "/health") {
      return json(response, 200, { ok: true });
    }
    if (request.method !== "POST" || request.url !== "/search") {
      return json(response, 404, { error: "Not found" });
    }
    if (!isAuthorized(secret, request.headers.authorization)) {
      return json(response, 401, { error: "Unauthorized" });
    }

    let input;
    try {
      input = validateInput(await readJson(request));
    } catch {
      if (!request.complete) response.setHeader("Connection", "close");
      return json(response, 400, {
        error:
          "Invalid search parameters; use Iran/Tehran, desktop or mobile and depth 10-100",
      });
    }
    const remainingPause = googleSearchPausedUntil - now();
    if (remainingPause > 0) {
      return sendGoogleChallenge(response, remainingPause);
    }
    if (activeSearches >= MAX_ACTIVE_SEARCHES) {
      response.setHeader("Retry-After", "30");
      return json(response, 429, {
        error: "Search capacity reached; retry later",
      });
    }

    activeSearches += 1;
    try {
      return json(response, 200, await search(input));
    } catch (error) {
      if (error instanceof GoogleChallengeError) {
        googleSearchPausedUntil = now() + GOOGLE_CHALLENGE_COOLDOWN_MS;
        return sendGoogleChallenge(response, GOOGLE_CHALLENGE_COOLDOWN_MS);
      }
      console.error(error);
      return json(response, 503, {
        error: "Google results could not be verified; retry later",
      });
    } finally {
      activeSearches -= 1;
    }
  });
}

import assert from "node:assert/strict";
import { once } from "node:events";
import { test } from "node:test";
import { createSearchServer } from "./search-server.mjs";
import { GoogleChallengeError, isObject } from "./search-policy.mjs";

/** @param {Response} response */
async function readObject(response) {
  /** @type {unknown} */
  const result = await response.json();
  assert.ok(isObject(result));
  return result;
}

/** @param {import("node:http").Server} server */
function port(server) {
  const address = server.address();
  assert.ok(address && typeof address !== "string");
  return address.port;
}

await test("oversized search requests receive a 400 response", async (t) => {
  const search = t.mock.fn();
  const server = createSearchServer("test-secret", search);
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => new Promise((resolve) => server.close(resolve)));

  const response = await fetch(`http://127.0.0.1:${port(server)}/search`, {
    method: "POST",
    headers: { authorization: "Bearer test-secret" },
    body: JSON.stringify({ query: "a".repeat(128 * 1024) }),
  });

  assert.equal(response.status, 400);
  const { error } = await readObject(response);
  assert.equal(typeof error, "string");
  assert.match(error, /Invalid search parameters/);
  assert.equal(search.mock.callCount(), 0);
});

await test("Google verification pages return a distinct error without ranking data", async (t) => {
  let now = Date.now();
  let challenged = false;
  const search = t.mock.fn(async () => {
    if (challenged) return { organic_results: [{ position: 1 }] };
    challenged = true;
    throw new GoogleChallengeError();
  });
  const server = createSearchServer("test-secret", search, { now: () => now });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => new Promise((resolve) => server.close(resolve)));

  const request = () =>
    fetch(`http://127.0.0.1:${port(server)}/search`, {
      method: "POST",
      headers: { authorization: "Bearer test-secret" },
      body: JSON.stringify({ query: "seo" }),
    });
  const response = await request();
  const result = await readObject(response);

  assert.equal(response.status, 503);
  assert.equal(response.headers.get("Retry-After"), "900");
  assert.equal(result.error_code, "GOOGLE_CHALLENGE");
  assert.equal(result.organic_results, undefined);

  now += 60_000;
  const paused = await request();
  assert.equal(paused.status, 503);
  assert.equal(paused.headers.get("Retry-After"), "840");
  assert.equal((await readObject(paused)).error_code, "GOOGLE_CHALLENGE");
  assert.equal(search.mock.callCount(), 1);

  now += 840_000;
  const resumed = await request();
  assert.equal(resumed.status, 200);
  assert.deepEqual((await readObject(resumed)).organic_results, [
    { position: 1 },
  ]);
  assert.equal(search.mock.callCount(), 2);
});

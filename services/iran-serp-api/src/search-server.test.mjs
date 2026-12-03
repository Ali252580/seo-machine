import assert from "node:assert/strict";
import { once } from "node:events";
import { test } from "node:test";
import { createSearchServer } from "./search-server.mjs";
import { GoogleChallengeError } from "./search-policy.mjs";

test("oversized search requests receive a 400 response", async (t) => {
  const search = t.mock.fn();
  const server = createSearchServer("test-secret", search);
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => new Promise((resolve) => server.close(resolve)));

  const response = await fetch(
    `http://127.0.0.1:${server.address().port}/search`,
    {
      method: "POST",
      headers: { authorization: "Bearer test-secret" },
      body: JSON.stringify({ query: "a".repeat(128 * 1024) }),
    },
  );

  assert.equal(response.status, 400);
  assert.match((await response.json()).error, /Invalid search parameters/);
  assert.equal(search.mock.callCount(), 0);
});

test("Google verification pages return a distinct error without ranking data", async (t) => {
  const server = createSearchServer("test-secret", async () => {
    throw new GoogleChallengeError();
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => new Promise((resolve) => server.close(resolve)));

  const response = await fetch(
    `http://127.0.0.1:${server.address().port}/search`,
    {
      method: "POST",
      headers: { authorization: "Bearer test-secret" },
      body: JSON.stringify({ query: "seo" }),
    },
  );
  const result = await response.json();

  assert.equal(response.status, 503);
  assert.equal(result.error_code, "GOOGLE_CHALLENGE");
  assert.equal(result.organic_results, undefined);
});

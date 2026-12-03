import assert from "node:assert/strict";
import { once } from "node:events";
import { test } from "node:test";
import { createSearchServer } from "./search-server.mjs";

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

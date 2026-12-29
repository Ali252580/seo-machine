import test from "node:test";
import assert from "node:assert/strict";
import { collect } from "./live-worker.mjs";
import { GoogleChallengeError } from "./search-policy.mjs";
const job = {
  query: "روف گاردن",
  device: "mobile",
  language: "fa",
  depth: 10,
  id: "test",
  lease: "attempt",
};
await test("reports CAPTCHA explicitly without submitting a fabricated position", async () => {
  const result = await collect(job, async () => {
    throw new GoogleChallengeError();
  });
  assert.equal(result.code, "GOOGLE_CHALLENGE");
  assert.equal(result.links, undefined);
});
await test("rejects empty or discontinuous evidence", async () => {
  for (const rows of [[], [{ position: 2, link: "https://example.ir" }]])
    assert.equal(
      (await collect(job, async () => ({ organic_results: rows }))).code,
      "UNREADABLE",
    );
});
await test("only sends observed links and time with the leased job", async () => {
  const result = await collect(job, async () => ({
    organic_results: [
      { position: 1, link: "https://example.ir", title: "not needed" },
    ],
    search_metadata: { checked_at: "2026-01-01T00:00:00Z" },
  }));
  assert.deepEqual(result, {
    kind: "complete",
    links: ["https://example.ir"],
    id: job.id,
    lease: job.lease,
    observedAt: "2026-01-01T00:00:00Z",
  });
});

await test("distinguishes a rate limit without a CAPTCHA form", async () => {
  const result = await collect(job, async () => {
    throw Error("Google search returned HTTP 429");
  });
  assert.equal(result.code, "GOOGLE_RATE_LIMIT");
});

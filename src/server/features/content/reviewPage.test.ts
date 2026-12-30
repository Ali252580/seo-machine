import { it, expect, vi } from "vitest";
import { createClient } from "@libsql/client";
import { drizzle } from "drizzle-orm/libsql";
import { readFileSync } from "node:fs";
import { applyRevision, versionSchema } from "@/shared/siteRevisions";
vi.mock("cloudflare:workers", () => ({ env: { DATABASE_PROVIDER: "d1" } }));
const domain = "example.ir",
  url = "https://example.ir/design";
const original =
  '<main><p>برای اجرای روف گاردن به زهکشی توجه کنید.</p><img src="/x"><p>آبیاری قطره‌ای</p></main>';
let raw = original;
vi.mock("@/server/lib/scrape", () => ({
  readSetupPage: async (
    _url: string,
    _domain: string,
    inspect: (html: string) => void,
  ) => inspect(raw),
}));
vi.mock("./contentClusters", () => ({
  readContentClusters: async () => [
    {
      pillar: { title: "روف گاردن", url: "https://example.ir/roof" },
      pages: [{ url, title: "طراحی روف گاردن" }],
    },
  ],
}));
vi.mock("../project-context/services/ProjectContextService", () => ({
  ProjectContextService: { getProjectContext: async () => ({ keyPages: [] }) },
}));
it("stores only the approved patch, checks the live source, and isolates projects", async () => {
  const client = createClient({ url: "file::memory:" });
  try {
    vi.doMock("@/db", () => ({ db: drizzle(client) }));
    await client.executeMultiple(
      [
        "CREATE TABLE projects (id text PRIMARY KEY);",
        "INSERT INTO projects (id) VALUES ('one'),('two');",
        ...readFileSync("drizzle/0042_project_memory.sql", "utf8")
          .split("--> statement-breakpoint")
          .filter((s) => !s.includes("DROP TABLE")),
      ].join("\n"),
    );
    const { reviewPage, saveReview, savedReviews } =
      await import("./reviewPage");
    const page = await reviewPage("one", domain, url);
    expect(page.changes).toHaveLength(1);
    expect(await savedReviews("one", domain)).toEqual([]);
    const change = page.changes[0];
    expect(change.before).toBe("روف گاردن");
    raw = original.replace("زهکشی", "گیاهان");
    await expect(
      saveReview("one", domain, url, page.html, change),
    ).rejects.toThrow();
    raw = original;
    await saveReview("one", domain, url, page.html, change);
    const read = await reviewPage("one", domain, url);
    expect(versionSchema.parse(JSON.parse(read.raw ?? "null")).html).toBe(
      applyRevision(page.html, page.html, change),
    );
    expect(await savedReviews("two", domain)).toEqual([]);
    expect(await savedReviews("one", domain)).toHaveLength(1);
    await expect(
      saveReview("one", domain, url, page.html, change),
    ).rejects.toThrow();
  } finally {
    client.close();
  }
});

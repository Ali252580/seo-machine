import { readFileSync } from "node:fs";
import { decide, verify } from "@/shared/seoFix";
import { headTitles } from "./fixMonitor";
import { titleConflict } from "./fixQueue";
import type { SQLInputValue } from "node:sqlite";
import { it, expect, vi } from "vitest";
import { queueFixes, listFixes, actOnFix, runFixMonitor } from "./fixQueue";
const { read } = vi.hoisted(() => ({ read: vi.fn() }));
vi.mock("@/server/lib/scrape", () => ({ readPages: read }));
vi.mock("../gsc/services/GscService", () => ({
  GscService: { getPerformance: vi.fn() },
}));
vi.mock("@/db/schema", () => import("@/db/d1/schema"));
vi.mock("@/db", async () => {
  const { DatabaseSync } = await import("node:sqlite");
  const { drizzle } = await import("drizzle-orm/sqlite-proxy");
  const sqlite = new DatabaseSync(":memory:");
  sqlite.exec(`CREATE TABLE projects(id TEXT PRIMARY KEY,domain TEXT,archived_at TEXT);
 INSERT INTO projects(id,domain) VALUES ('A','example.com'),('B','example.com');
 CREATE TABLE project_context_sections(project_id TEXT,key TEXT,title TEXT,content TEXT,updated_at TEXT,updated_by TEXT,PRIMARY KEY(project_id,key));`);
  return {
    db: drizzle(async (query, params: SQLInputValue[]) => {
      const statement = sqlite.prepare(query);
      statement.setReturnArrays(true);
      return { rows: statement.all(...params) };
    }),
  };
});
it("stores one active fix per project and URL and verifies only due, approved drafts", async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  try {
    const domain = "example.com";
    const item = {
      id: "p",
      pageTitle: "قبل",
      title: "بهبود",
      page: "https://example.com/post/",
      skill: "seo-coach" as const,
      action: "review",
      evidence: "e",
      plan: {
        decision: "improve" as const,
        rationale: "r",
        suggestedTitle: "بعد",
        outline: [],
        steps: ["s"],
        successMeasure: "views",
      },
    };
    await queueFixes("A", [
      item,
      item,
      { ...item, page: "https://other.example/" },
    ]);
    await queueFixes("B", [item]);
    const fixes = await listFixes("A", domain);
    expect(fixes).toHaveLength(1);
    const id = fixes[0].id;
    expect(await actOnFix("B", domain, "u", id, "approve")).toBe("changed");
    expect(await runFixMonitor()).toBe(0);
    expect(read).not.toHaveBeenCalled();
    read.mockResolvedValue({
      pages: [{ url: item.page, title: item.pageTitle, text: "text" }],
    });
    expect(await actOnFix("A", domain, "u", id, "approve")).toBe("ok");
    expect((await listFixes("A", domain))[0].draft).toBe("بعد");
    expect((await listFixes("B", domain))[0].state).toBe("review");
    expect(await runFixMonitor()).toBe(0);
    vi.setSystemTime(Date.now() + 2 * 86400000);
    read.mockResolvedValue({
      pages: [{ url: item.page, title: "بعد", text: "text" }],
    });
    expect(await runFixMonitor()).toBe(1);
    expect((await listFixes("A", domain))[0].state).toBe("tracking");
    await actOnFix("A", domain, "u", id, "dismiss");
    await queueFixes("A", [item]);
    expect((await listFixes("A", domain)).map((fix) => fix.state)).toEqual([
      "dismissed",
    ]);
  } finally {
    vi.useRealTimers();
  }
});

it("detects duplicate head titles and requires exactly one approved title after application", () => {
  const html = process.env.SEO_HTML_REPLAY
    ? readFileSync(process.env.SEO_HTML_REPLAY, "utf8")
    : "<html><head><title>عنوان طولانی‌تر</title><title>عنوان</title></head><body><svg><title>icon</title></svg></body></html>";
  const titles = headTitles(html)!;
  expect(titles).toHaveLength(2);
  const url = "https://example.com/article";
  const fix = titleConflict(url, titles)!;
  const source = { url, title: titles[0], titles, text: "body" };
  const now = new Date().toISOString();
  const draft = decide(fix, "approve", "actor", now, source);
  expect(draft.draft).toContain("<title>");
  expect(verify(draft, { ...source, title: fix.title }, now).state).toBe(
    "draft",
  );
  expect(
    verify(draft, { ...source, title: fix.title, titles: [fix.title] }, now)
      .state,
  ).toBe("tracking");
  expect(titleConflict(url, [fix.title])).toBeNull();
});

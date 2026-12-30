import { describe, it, expect, vi } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { AuditProgressPanel } from "@/client/features/audit/results/AuditProgressPanel";
import {
  auditProgress,
  auditSummary,
  type AuditSnapshot,
} from "./auditProgress";
import { collectAuditEvidence } from "./auditEvidence";

const { completedSnapshot } = vi.hoisted(() => ({
  completedSnapshot: vi.fn(),
}));
vi.mock("../repositories/AuditRepository", () => ({
  AuditRepository: { completedSnapshot },
}));

const root = "https://example.ir/";
const page = (url = root, statusCode = 200, fetchClass = "ok") => ({
  url,
  statusCode,
  fetchClass,
  title: "عنوان صفحه",
  wordCount: 510,
});
const issue = (issueType: string, pageUrl = root, targetUrl?: string) => ({
  pageUrl,
  issueType,
  detailsJson: targetUrl ? JSON.stringify({ targetUrl }) : null,
});
function snapshot(
  issues: AuditSnapshot["issues"],
  pages = [page()],
): AuditSnapshot {
  return {
    id: "current",
    startUrl: root,
    startedAt: "2026-03-20T14:00:00Z",
    pages,
    issues,
  };
}
const prior = (issues: AuditSnapshot["issues"], pages = [page()]) => ({
  ...snapshot(issues, pages),
  id: "old",
  startedAt: "2026-03-01T10:00:00Z",
});
describe("audit progress", () => {
  it("treats a first crawl and a different start page as baselines, never as regressions", () => {
    const now = snapshot([issue("missing-title"), issue("missing-title")]);
    for (const old of [
      undefined,
      { ...prior([]), startUrl: root + "shop" },
      now,
    ]) {
      const report = auditProgress(now, old);
      expect(report.counts.observed).toBe(1);
      expect(report.counts.new).toBe(0);
      expect(report.previousAt).toBeNull();
    }
  });
  it("separates persistent, new and no-longer-observed page issues and caps the preview", () => {
    const now = snapshot([issue("missing-title"), issue("heading-order-skip")]);
    const report = auditProgress(
      now,
      prior([issue("heading-order-skip"), issue("missing-h1")]),
    );
    expect(report.counts).toEqual({
      new: 1,
      persistent: 1,
      observed: 0,
      absent: 1,
      unknown: 0,
    });
    expect(report.matchedPages).toBe(1);
    expect(auditSummary(report).top.map((x) => x.type)).toEqual([
      "missing-title",
    ]);
    const html = renderToStaticMarkup(
      createElement(AuditProgressPanel, { report: auditSummary(report) }),
    );
    expect(html).toContain("عنوان صفحه ثبت نشده");
    expect(html).toContain("دیگر دیده نشد");
    expect(html).toContain('href="https://example.ir/"');
  });
  it("does not claim a fix when the page is missing, blocked, redirected, unparsed or a server error", () => {
    for (const pages of [
      [],
      [page(root, 403, "blocked")],
      [page(root, 429, "rate_limited")],
      [page(root, 0, "error")],
      [page(root, 301)],
      [page(root, 500)],
      [{ ...page(), wordCount: 0, title: "" }],
    ]) {
      const report = auditProgress(
        snapshot([], pages),
        prior([issue("missing-h1")]),
      );
      expect(report.counts.unknown).toBe(1);
      expect(report.counts.absent).toBe(0);
    }
  });
  it("keeps crawl-dependent and unavailable link results separate", () => {
    const old = prior(
      [
        issue("duplicate-title"),
        issue("broken-internal-link", root, root + "a"),
        issue("broken-internal-link", root, root + "b"),
      ],
      [page(), page(root + "a", 404), page(root + "b", 404)],
    );
    const now = snapshot(
      [issue("broken-internal-link", root, root + "b")],
      [page(), page(root + "b", 404)],
    );
    expect(auditProgress(now, old).counts).toMatchObject({
      persistent: 1,
      unknown: 2,
      absent: 0,
    });
    now.pages.push(page(root + "a"));
    expect(auditProgress(now, old).counts).toMatchObject({
      persistent: 1,
      unknown: 1,
      absent: 1,
    });
  });
  it("ignores inaccessible and unrelated hosts, and bounds the response", () => {
    const pages = [
      page("https://other.example/"),
      page(root + "private", 403, "blocked"),
      ...Array.from({ length: 15 }, (_, i) => page(root + i)),
    ];
    const report = auditSummary(
      auditProgress(
        snapshot(
          pages.map((p) => issue("missing-h1", p.url)),
          pages,
        ),
      ),
    );
    expect(report.counts.observed).toBe(15);
    expect(report.top).toHaveLength(3);
    expect(report.examples.observed).toHaveLength(10);
  });
  it("isolates runs by project and excludes stale audits from automation", async () => {
    const now = Date.parse("2026-03-21T00:00:00Z");
    const run = { ...snapshot([issue("missing-h1")]), domain: "example.ir" };
    completedSnapshot
      .mockResolvedValueOnce({ ...run, domain: "another.ir" })
      .mockResolvedValueOnce({ ...run, startedAt: "2025-01-02T10:00:00Z" })
      .mockResolvedValueOnce(run)
      .mockResolvedValueOnce(prior([]));
    expect((await collectAuditEvidence("p", now)).status).toBe("empty");
    expect((await collectAuditEvidence("p", now)).status).toBe("stale");
    expect(await collectAuditEvidence("p", now)).toMatchObject({
      status: "connected",
      run: { id: run.id, findings: [{ change: "new", type: "missing-h1" }] },
    });
    expect(completedSnapshot).toHaveBeenLastCalledWith("p", run);
  });
});

it("separates priority labels from the two-member duplicate groups", () => {
  const urls = ["contact", "تماس", "portfolio", "category/portfolio"].map(
    (p) => root + p,
  );
  const data = auditSummary(
    auditProgress(
      snapshot(
        urls.map((url) => ({
          ...issue("duplicate-title", url),
          detailsJson: JSON.stringify({ groupSize: 2 }),
        })),
        urls.map((url) => page(url)),
      ),
    ),
  );
  const html = renderToStaticMarkup(
    createElement(AuditProgressPanel, { report: data }),
  );
  expect(html).toContain("اولویت ۳");
  expect(data.top.map((p) => p.groupSize)).toEqual([2, 2, 2]);
});
it("prefers service pages to author archives for equal issues", () => {
  const urls = ["author/admin/", "services/"].map((p) => root + p);
  expect(
    auditSummary(
      auditProgress(
        snapshot(
          urls.map((url) => issue("missing-meta-description", url)),
          urls.map((url) => page(url)),
        ),
      ),
    ).top[0].url,
  ).toBe(urls[1]);
});

it("preserves broken-link evidence across Persian URL spellings", () => {
  const url = root + "صفحه",
    escaped = encodeURI(url).toLowerCase();
  const old = prior(
    [issue("broken-internal-link", root, url)],
    [page(), page(escaped, 404)],
  );
  expect(auditProgress(snapshot([]), old).counts.unknown).toBe(1);
  expect(
    auditProgress(snapshot([], [page(), page(url)]), old).counts.absent,
  ).toBe(1);
});

it("compares 50 pages against 10 without reporting 49 unobserved findings as fixes", () => {
  const pages = Array.from({ length: 50 }, (_, n) => page(root + n));
  const repeated = [
    ...pages.slice(0, 10).map((p) => issue("missing-h1", p.url)),
    issue("missing-title", pages[0].url),
  ];
  const all = [
    ...repeated,
    ...pages.slice(10).map((p) => issue("missing-h1", p.url)),
    ...pages.slice(10, 19).map((p) => issue("missing-title", p.url)),
  ];
  const report = auditProgress(
    snapshot(repeated, pages.slice(0, 10)),
    prior(all, pages),
  );
  expect(report.counts).toMatchObject({
    persistent: 11,
    unknown: 49,
    absent: 0,
  });
  expect(report.baselineStats).toMatchObject({ raw: 60, unique: 60 });
});

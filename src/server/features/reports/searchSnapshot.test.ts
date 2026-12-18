import { describe, expect, it } from "vitest";
import { buildSearchSnapshot, snapshotPeriods } from "./searchSnapshot";

const periods = snapshotPeriods(7, new Date("2026-01-05T05:10:00Z"));
const daily = { clicks: 5, impressions: 25, ctr: 0.2, position: 11 };
const input = {
  site: "sc-domain:example.org",
  periods,
  current: [daily],
  previous: [],
  queryPages: [],
};

describe("search snapshot", () => {
  it("only inserts rival evidence as escaped text", () => {
    const report = buildSearchSnapshot({
      ...input,
      rankNotes: ["example.org <script>alert(1)</script>"],
    })!;
    expect(report.html).toContain("ردیابی رتبه و رقبا");
    expect(report.html).toContain("&lt;script&gt;");
    expect(report.html).not.toContain("<script>");
  });
  it("uses adjacent equal inclusive periods across the year boundary", () => {
    expect(periods).toEqual({
      current: { startDate: "2025-12-27", endDate: "2026-01-02" },
      previous: { startDate: "2025-12-20", endDate: "2025-12-26" },
    });
    expect(snapshotPeriods(28, new Date("2024-03-03Z")).current).toEqual({
      startDate: "2024-02-02",
      endDate: "2024-02-29",
    });
  });
  it("distinguishes no data from measured zero clicks", () => {
    expect(buildSearchSnapshot({ ...input, current: [] })).toBeNull();
    const report = buildSearchSnapshot({
      ...input,
      current: [{ ...daily, clicks: 0 }],
    })!;
    expect(report.summary).toContain("۰ کلیک ثبت شد");
    expect(report.summary).toContain("داده‌ای در دست نیست");
    expect(report.html).toContain("<td>۰</td><td>—</td>");
  });
  it("compares absolute counts even when the baseline is zero", () => {
    expect(
      buildSearchSnapshot({ ...input, previous: [{ ...daily, clicks: 0 }] })
        ?.summary,
    ).toContain("۵ کلیک بیشتر");
  });
  it("shows a real candidate and encodes untrusted source data as plain text", () => {
    const doc = buildSearchSnapshot({
      ...input,
      site: "example<site>",
      queryPages: [
        { ...daily, keys: ["query <tag>", "https://example.test/a&b"] },
      ],
    })!;
    expect(doc.html).toContain("example&lt;site&gt;");
    expect(doc.html).toContain("query &lt;tag&gt;");
    expect(doc.html).toContain("a&amp;b");
    expect(doc.html).toContain("۲۵ نمایش");
  });
});

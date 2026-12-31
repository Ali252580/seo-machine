import { finalDocument, section } from "./finalDocument";
import { it, expect } from "vitest";
import { snapshotView } from "./snapshotView";
import { buildSearchSnapshot, snapshotPeriods } from "./searchSnapshot";
const input = {
  site: "https://example.org/",
  periods: snapshotPeriods(7, new Date("2026-12-08T10:00:00Z")),
  current: [
    { clicks: 803, impressions: 13976, position: 6.5, ctr: 803 / 13976 },
  ],
  previous: [
    { clicks: 703, impressions: 14070, position: 7, ctr: 703 / 14070 },
  ],
  queryPages: [
    {
      keys: ["عبارت", "https://example.org/"],
      clicks: 3,
      impressions: 195,
      position: 9,
      ctr: 3 / 195,
    },
  ],
};
it("renders existing snapshots with labeled comparisons and preserves evidence", () => {
  const s = snapshotView(
    buildSearchSnapshot({ ...input, rankNotes: ["<script>test</script>"] })!
      .html,
  );
  expect(s.match(/<article>/g)).toHaveLength(4);
  for (const label of [
    "۱۰۰ بیشتر",
    "۹۴ کمتر",
    "۰٫۷ واحد درصد بیشتر",
    "۰٫۵ رتبه بهتر",
    "۱۹۵",
    "&lt;script&gt;test",
    "قدم بعدی پیشنهادی",
    "https://example.org/",
  ])
    expect(s).toContain(label);
  expect(s).not.toContain("<script>");
});
it("does not mistake missing comparisons for zero or restyle other documents", () => {
  const report = buildSearchSnapshot({ ...input, previous: [] })!;
  expect(snapshotView(report.html)).toContain("بدون مقایسه");
  expect(snapshotView("<p>other</p>")).toBe("<p>other</p>");
});

it("restyles saved final reports with embedded Persian typography and safe chapter navigation", () => {
  const { html } = finalDocument(
    "example.org",
    "2026-12-31T11:00:00Z",
    [
      section(
        "سرعت سایت",
        "سرعت صفحهٔ اصلی در موبایل افت کرده است.",
        "تصاویر بزرگ صفحه را بررسی کنید.",
        null,
        "critical",
      ),
      section(
        "سئوی فنی و خزش",
        "سه صفحه نیاز به بازبینی دارند.",
        "عنوان‌های تکراری را بازبینی کنید.",
        null,
        "review",
      ),
      section(
        "رتبهٔ کلمات کلیدی",
        "برای این دوره داده‌ای ثبت نشده است.",
        "<script>نمونه</script>",
        null,
        "missing",
      ),
    ],
    null,
  );
  const result = snapshotView(html);
  expect(result).toContain("font/woff2;base64,");
  expect(result).toContain('href="#section-1"');
  expect(result).toContain('id="section-3"');
  expect(result).toContain("&lt;script&gt;");
  expect(result).not.toContain("<script>");
});

it("separates direct timings, preserves escaped labels and isolates date ranges", () => {
  const { html } = finalDocument(
    "example.org",
    "2026-12-31T11:00:00Z",
    [
      section(
        "سرعت سایت و تجربهٔ کاربر",
        "سنجش مستقیم پاسخ سرور · سنجش مستقیم صفحهٔ اصلی · زمان پاسخ ۵۵۵ میلی‌ثانیه · دریافت HTML ۱٬۳۶۹ میلی‌ثانیه · ۱۴۰۵/۱۰/۱۰",
        "پایش صفحات دیگر",
        "2026-12-31T09:00:00Z",
      ),
      section(
        "عملکرد جست‌وجو در گوگل",
        "2026-12-23 تا 2026-12-29 · ۱۹ عبارت قابل مقایسه · ۲ <script>نمونه</script>",
        "بررسی صفحه",
        null,
        "review",
      ),
    ],
    null,
  );
  const result = snapshotView(html);
  expect(result).toContain('<dl class="timings">');
  expect(result).toContain("<strong>۵۵۵</strong> میلی‌ثانیه");
  expect(result).toContain("<strong>۱٬۳۶۹</strong> میلی‌ثانیه");
  expect(result).toContain(
    '<bdi dir="ltr">2026-12-23</bdi> تا <bdi dir="ltr">2026-12-29</bdi>',
  );
  expect(result).toContain("&lt;script&gt;");
  expect(result).not.toContain("<script>");
  expect(snapshotView(html.replace("دریافت HTML", "دریافت فایل"))).toContain(
    "دریافت فایل ۱٬۳۶۹ میلی‌ثانیه",
  );
});

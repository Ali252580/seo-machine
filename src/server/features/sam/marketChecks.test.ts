import { withStoredLocalChecks } from "./marketChecks";
import { it, expect, vi, beforeEach } from "vitest";
import { skillRunSchema } from "@/shared/automaticSkills";
import { marketSignals } from "./marketSignals";
import { checkStoredMarket, localChecks, prospectChecks } from "./marketChecks";
import { inspect } from "./marketRead";

const { read } = vi.hoisted(() => ({ read: vi.fn() }));
vi.mock("@/server/lib/scrape", () => ({ readSetupPage: read }));
const home = "https://example.org/";
const page = (url: string) => ({
  url,
  title: "تعمیرات",
  excerpt: "خدمات",
  phone: false,
  localSchema: false,
});
beforeEach(() => {
  read.mockReset().mockImplementation(async (url: string) => ({
    page: {
      ...page(url),
      text: "شرایط عضویت داشتن پروانۀ تأسیس و بهره برداری یا گواهی فعالیت صنعتی",
    },
  }));
});
it("checks actual links and structured data, skipping snippets and template markup", () => {
  const html =
    '<script>let x = \'<a href="tel:123">\'</script><template><a href="tel:123"></a></template>09123456789 <script type="application/ld+json">broken</script>';
  expect(marketSignals(html, home)).toMatchObject({
    phone: false,
    localSchema: false,
  });
  expect(
    marketSignals(
      html +
        '<a href=" TEL:+98000">call</a><script type="application/ld+json">{"@graph":[{"@type":["Organization","Plumber"]}]}</script>',
      home,
    ),
  ).toMatchObject({ phone: true, localSchema: true });
});
it("prefers admission rules over advertising and rejects unsafe contact links", () => {
  const links =
    '<a href="/ads">تبلیغات</a><a href="https://user@domain.org/rules">شرایط عضویت</a><a href="/contact-us/">تماس</a><a href="/rules"><b>شرایط عضویت</b></a>';
  expect(marketSignals(links, home)).toMatchObject({
    policy: home + "rules",
    contact: home + "contact-us/",
  });
});
it("keeps licensing separate from editorial ads and does not infer a price", async () => {
  const check = await prospectChecks([
    { ...page(home), policy: "https://other.example/terms" },
    { ...page("https://mag.example/"), excerpt: "تبلیغات و معرفی برند" },
  ]);
  expect(check.items[0].detail).toContain("احتمال هزینه");
  expect(check.items[1].detail).toContain("پروانه");
  expect(check.items[1].detail).toContain("دامنهٔ دیگری");
  expect(check.items[1].sources).toHaveLength(2);
  expect(read).toHaveBeenCalledTimes(1);
});
it("degrades gracefully when the rules page fails", async () => {
  read.mockRejectedValue(new Error("offline"));
  expect(await inspect(home)).toBeNull();
  const check = await prospectChecks([
    { ...page(home), policy: home + "rules" },
  ]);
  expect(check.items[0].detail).toContain("خوانده نشد");
  expect(check.items[0].detail).toContain("نامشخص");
});
it("prioritizes direct contact and omits archives and already fixed issues", () => {
  const rows = [
    page(home + "category/hvac/"),
    page(home + "service/"),
    page(home),
    { ...page(home + "contact-us/"), phone: true, localSchema: true },
  ];
  const check = localChecks(rows);
  expect(check.items.map((i) => i.sources)).toEqual([
    [home],
    [home + "service/"],
  ]);
  expect(localChecks([page(home)]).items[1].title).toContain("ساختاریافته");
});
it("reads only matching project pages from an older report and never trusts arbitrary body links", async () => {
  const run = skillRunSchema.parse({
    name: "local-seo",
    status: "reviewed",
    tools: [],
    updatedAt: new Date().toISOString(),
    report:
      "صفحهٔ مبنا · " +
      home +
      "\n\n**صفحه**\n\n" +
      home +
      "\n\n**other**\n\nhttps://other.example/\n\n" +
      home +
      "private",
  });
  expect(await checkStoredMarket(run, "new.example")).toBeNull();
  const result = await checkStoredMarket(run, "example.org");
  expect(result?.urls).toEqual([home]);
  expect(read).toHaveBeenCalledTimes(1);
  expect(
    skillRunSchema.parse({ ...run, marketCheck: result }).marketCheck,
  ).toEqual(result);
});

it("derives priorities from zero-only archived counts without re-reading pages", () => {
  const run = skillRunSchema.parse({
    name: "local-seo",
    status: "reviewed",
    tools: [],
    updatedAt: new Date().toISOString(),
    report:
      "محدودهٔ ذکرشده در سایت · غرب تهران\n\nاز ۵ صفحهٔ خوانده‌شده، ۰ صفحه پیوند تماس تلفنی و ۰ صفحه نشانهٔ ساختاریافتهٔ کسب‌وکار محلی داشتند. رتبهٔ نقشه اندازه‌گیری نشد.\n\nصفحهٔ مبنا · " +
      home +
      "\n\n**صفحه**\n\n" +
      home +
      "\n\n**تماس**\n\n" +
      home +
      "contact-us/",
  });
  const preview = withStoredLocalChecks(run, "example.org");
  expect(preview.marketCheck?.items[0].sources).toEqual([
    home,
    home + "contact-us/",
  ]);
  expect(
    withStoredLocalChecks(run, "different.example").marketCheck,
  ).toBeUndefined();
  expect(
    withStoredLocalChecks(
      { ...run, report: run.report.replace("۰ صفحه", "۱ صفحه") },
      "example.org",
    ).marketCheck,
  ).toBeUndefined();
  expect(run.marketCheck).toBeUndefined();
  expect(read).not.toHaveBeenCalled();
});

import { it, expect, vi } from "vitest";
import { fixtureDb } from "./fixture-db";
import { collectBrand, siteDraft } from "./siteBrand";
import { proposeBrand } from "./proposeBrand";
import { nodePageFetch } from "@/server/lib/audit/node-fetch";
import { current, save } from "./store";
import { resolve } from "./scope";
import { owner } from "./fixture";
import { profileSchema } from "@/shared/visibility/profile";
vi.mock("@/server/lib/audit/node-fetch", () => ({ nodePageFetch: vi.fn() }));
const origin = "https://example.com";
const prose =
  "کارگاه ما در غرب تهران برای طراحی قطعات صنعتی فعالیت می‌کند و خدمات ساخت قطعات یدکی و تعمیر دستگاه‌های کارخانه را به مشتریان ارائه می‌دهد.";
const content =
  "برای انتخاب ابعاد مناسب قطعه لازم است ابتدا نوع دستگاه و مدل دقیق آن مشخص شود و سپس نقشه صنعتی و اندازه‌های قطعه بررسی شود تا طراحی مناسب انجام شود.";
const home = `<html lang="fa-IR"><meta property="og:site_name" content="کارگاه نمونه"><meta name="description" content="خدمات صنعتی در غرب تهران شامل طراحی صنعتی، ساخت قطعات و تعمیر دستگاه‌ها با ضمانت"><h1>کارگاه نمونه تهران</h1><main><p>${prose}</p></main>
<a href="/about">درباره ما</a>
<a href="/contact">تماس با ما</a>
<a href="https://instagram.com/example">Instagram</a>
<a href="https://other.invalid/services/x">خدمات خارج از سایت</a>
<a href="/services/part">طراحی صنعتی</a>
<a href="/services/empty">تعمیر خودرو</a>
<a href="/services/demo">ساخت آزمایشی</a>
<a href="/services/copy">طراحی مشابه</a>
<a href="/services/forbidden">تولید داخلی</a>
<a href="/services/out">خدمات دیگر</a>
<a href="/services/hidden">خدمات پنهان</a></html>`;
function fake(url: string) {
  const path = new URL(url).pathname;
  if (path === "/robots.txt")
    return new Response("User-agent: *\nDisallow: /services/forbidden");
  if (path === "/services/out")
    return new Response(null, {
      status: 302,
      headers: { location: "https://other.invalid/services/out" },
    });
  const html: Record<string, string> = {
    "/": home,
    "/about": "<p>لورم ایپسوم " + content + "</p>",
    "/contact": "<h1>تماس با ما</h1><footer>" + content + "</footer>",
    "/services/part": "<h1>طراحی قطعات صنعتی</h1><p>" + content + "</p>",
    "/services/empty":
      "<header><p>" +
      content +
      "</p></header><main><h1>خدمات</h1></main><footer><p>" +
      prose +
      "</p></footer>",
    "/services/demo": "<p>Lorem ipsum dolor sit amet " + content + "</p>",
    "/services/copy": "<h1>نسخه دیگر</h1><p>" + content + "</p>",
    "/services/hidden":
      '<meta name="robots" content="noindex"><p>' + content + "</p>",
  };
  return new Response(html[path] ?? "", {
    status: html[path] ? 200 : 404,
    headers: { "content-type": "text/html" },
  });
}
it("reads public evidence without prior audit, rejects templates, duplicate prose and off-site redirects", async () => {
  const read = vi.fn(async (url: string) => fake(url));
  const scan = await collectBrand("example.com", read);
  expect(scan).toBeTruthy();
  const draft = siteDraft(scan!, {
    projectName: "example",
    locale: "fa",
    market: "ایران",
  });
  expect(draft).toMatchObject({
    name: "example",
    locale: "fa-IR",
    about: "",
    contact: "",
    regions: ["غرب تهران"],
    activity: "خدمات صنعتی",
    social: ["https://instagram.com/example"],
    pages: [{ url: origin + "/services/part", topic: "طراحی قطعات صنعتی" }],
  });
  expect(draft.aliases).toContain("کارگاه نمونه");
  expect(draft.services).toContain("طراحی صنعتی");
  expect(draft.services).not.toContain("تعمیر خودرو");
  expect(
    read.mock.calls.every(
      ([url]) => new URL(url).origin === origin && !url.includes("forbidden"),
    ),
  ).toBe(true);
  expect(
    profileSchema.safeParse({ ...draft, confirmed: true, competitors: [] })
      .success,
  ).toBe(true);
});
it("does not turn a blank homepage or a blocked host into a reviewable profile", async () => {
  expect(
    await collectBrand(
      "example.com",
      async () => new Response(null, { status: 403 }),
    ),
  ).toBeNull();
  expect(
    await collectBrand(
      "example.com",
      async () =>
        new Response("<main>Coming soon</main>", {
          headers: { "content-type": "text/html" },
        }),
    ),
  ).toBeNull();
});
it("never saves on generation and does not change a previously approved profile", async () => {
  expect(fixtureDb()).toBeDefined();
  const c = await resolve(owner, true);
  const read = vi
    .mocked(nodePageFetch)
    .mockImplementation(async (url) => fake(url));
  expect(await proposeBrand({ ...c, manage: false })).toBeNull();
  expect(read).not.toHaveBeenCalled();
  const fresh = await proposeBrand(c);
  expect(fresh?.version).toBe(0);
  expect(await current(c)).toBeNull();
  const profile = profileSchema.parse({
    ...fresh!.profile,
    name: "برند تأییدشده",
    services: [
      "برق‌کاری ساختمان",
      "برقکاری ساختمان",
      "تعمیر کولر آبی",
      "تعمیر کولر گازی",
      "تعمیر کولر آبی و گازی",
      "نصب روشنایی و نورپردازی",
      "نصب انواع روشنایی و نورپردازی",
    ],
    market: "ایران",
    confirmed: true,
    competitors: [],
  });
  await save(c, profile, 0);
  const next = await proposeBrand(c);
  expect(next?.profile.aliases).toContain(profile.name);
  expect(next?.profile.services.slice(0, 4)).toEqual([
    "برق‌کاری ساختمان",
    "تعمیر کولر آبی",
    "تعمیر کولر گازی",
    "نصب روشنایی و نورپردازی",
  ]);
  expect(next?.profile.services).not.toContain("نصب انواع روشنایی و نورپردازی");
  expect((await current(c))?.profile).toEqual(profile);
});
it("shares one scan, reuses only complete results and falls back on outages, not robots denial", async () => {
  const c = { ...(await resolve(owner, true)), blocked: ["context"] };
  const fetch = vi
    .mocked(nodePageFetch)
    .mockImplementation(async (url) => fake(url));
  const [first, second] = await Promise.all([proposeBrand(c), proposeBrand(c)]);
  expect(first?.source).toBe("live");
  expect(second?.profile).toEqual(first?.profile);
  expect(
    fetch.mock.calls.filter(([url]) => url.endsWith("/robots.txt")),
  ).toHaveLength(1);
  fetch.mockClear();
  expect((await proposeBrand(c))?.source).toBe("recent");
  expect(fetch).not.toHaveBeenCalled();
  const now = Date.now();
  const clock = vi.spyOn(Date, "now").mockReturnValue(now + 11 * 60 * 1000);
  try {
    fetch.mockImplementation(
      async () =>
        new Response(null, { status: 503, headers: { "retry-after": "120" } }),
    );
    const fallback = await proposeBrand(c);
    expect(fallback?.source).toBe("fallback");
    expect(fallback?.at).toBe(first?.at);
    expect(fallback?.profile).toEqual(first?.profile);
    fetch.mockImplementation(
      async () => new Response("User-agent: *\nDisallow: /"),
    );
    expect(await proposeBrand(c)).toBeNull();
    fetch.mockImplementation(
      async () =>
        new Response(null, { status: 503, headers: { "retry-after": "120" } }),
    );
    expect(await proposeBrand(c)).toBeNull();
    fetch.mockImplementation(async (url) => fake(url));
    expect((await proposeBrand(c))?.source).toBe("live");
  } finally {
    clock.mockRestore();
  }
});

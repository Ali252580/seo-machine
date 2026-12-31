import { vi, expect, it } from "vitest";
import { lab } from "./samples.test-utils";
import {
  client,
  fetchMock,
  store,
  jobs,
  runner,
  provider,
  scope,
  now,
  show,
} from "./workflow.test-utils";
it("audits saved limits and enforces rolling, per-project and global caps independently", async () => {
  await client.execute(
    "CREATE TABLE admin_events(id TEXT PRIMARY KEY,actor TEXT,action TEXT,target TEXT,reason TEXT,previous TEXT,result TEXT,created_at TEXT,details TEXT)",
  );
  const { limitsInput, saveLimits } = await import("./limits");
  const limits = { project: 2, psi: 3, psiMinute: 1 };
  expect(limitsInput.safeParse({ ...limits, project: 4 }).success).toBe(false);
  expect(limitsInput.safeParse({ ...limits, psiMinute: 31 }).success).toBe(
    false,
  );
  await saveLimits("u", limits);
  const { caps } = await provider.config();
  expect(caps).toMatchObject(limits);
  expect(
    (await client.execute("select action from admin_events")).rows[0].action,
  ).toBe("speed-quota");
  const take = (id = "p") => store.quota(id, "psi", caps);
  expect(await take()).toBeFalsy();
  vi.setSystemTime(now + 59999);
  expect(await take("other")).toBe(now + 60000);
  vi.setSystemTime(now + 60000);
  expect(await take()).toBeFalsy();
  vi.setSystemTime(now + 120000);
  expect(await take()).toBeGreaterThan(now + 120000);
  expect(await take("other")).toBeFalsy();
  vi.setSystemTime(now + 180000);
  expect(await take("other")).toBeGreaterThan(now + 180000);
  expect(await store.speedUsage()).toMatchObject({ used: 3, minuteUsed: 0 });
});
it("renders both PageSpeed results in the private report and bills one credit per success", async () => {
  vi.stubEnv("CRUX_API_KEY", "");
  for (const device of ["mobile", "desktop"] as const) {
    const page = (await show()).pages[0];
    fetchMock.mockResolvedValueOnce(
      lab(
        device === "mobile" ? 0.61 : 0.92,
        false,
        "https://example.org/",
        device,
      ),
    );
    await store.update(scope, (v) =>
      jobs.manual(
        v,
        page,
        { device, explicit: true, request: device },
        "u",
        Date.now(),
      ),
    );
    await runner.drain(scope, await provider.config());
  }
  const { projectSummary } = await import("./summary");
  const summary = (await projectSummary("p", true))!;
  expect(
    (
      await client.execute(
        "select sum(charged_credits) as total from billing_usage",
      )
    ).rows[0].total,
  ).toBe(2);
  expect(fetchMock).toHaveBeenCalledTimes(2);
  for (const [url, init] of fetchMock.mock.calls) {
    expect(
      url instanceof Request ? url.url : url instanceof URL ? url.href : url,
    ).not.toContain("test-only-psi");
    expect(new Headers(init?.headers).get("X-Goog-Api-Key")).toBe(
      "test-only-psi",
    );
  }
  const { finalDocument, section } = await import("../reports/finalDocument");
  const { snapshotView } = await import("../reports/snapshotView");
  const { html } = finalDocument(
    "example.org",
    new Date(now).toISOString(),
    [section("سرعت سایت و تجربهٔ کاربر", summary.quality, "بررسی سرعت")],
    summary,
  );
  const view = snapshotView(html);
  expect(view.match(/class="repair-page"/g)).toHaveLength(2);
  expect(view).toContain("روش رفع و محل دقیق");
  expect(view).toContain("/asset.js");
  expect(view).not.toContain("do-not-save");
  for (const text of [
    "عملکرد صفحه · PageSpeed",
    "موبایل",
    "دسکتاپ",
    "امتیاز عملکرد ۶۱",
    "امتیاز عملکرد ۹۲",
    "TBT",
    "LCP",
    "CLS",
  ])
    expect(view).toContain(text);
  expect(view).not.toContain("test-only-psi");
});

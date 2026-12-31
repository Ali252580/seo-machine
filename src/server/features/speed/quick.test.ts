import { vi, expect, it } from "vitest";
import { field, missing } from "./samples.test-utils";
import {
  client,
  fetchMock,
  probe,
  store,
  jobs,
  runner,
  provider,
  scope,
  now,
  show,
  verifyCruxReport,
} from "./workflow.test-utils";
async function quick(request: string) {
  const page = (await show()).pages[0];
  return store.update(scope, (v) =>
    jobs.manual(
      v,
      page,
      { device: "mobile", request, explicit: false, quick: true },
      "u",
      Date.now(),
    ),
  );
}
it("bills a fresh quick result once with real-user metrics and no PSI call", async () => {
  probe.mockResolvedValueOnce({
    ms: 400,
    download: 1000,
    bytes: 150,
    redirects: 0,
    at: new Date(now).toISOString(),
  });
  fetchMock.mockResolvedValueOnce(missing()).mockResolvedValueOnce(field(true));
  await Promise.all([quick("a"), quick("a")]);
  const config = await provider.config();
  await runner.drain(scope, config);
  const report = await show();
  expect(report.balance).toBe(29);
  expect(report.probe?.ms).toBe(400);
  expect(report.field?.scope).toBe("origin");
  expect(report.last?.charged).toBe(1);
  expect(report.current?.lab).toBeUndefined();
  expect(report.summary?.readings.join(" ")).toMatch(
    /CrUX.*موبایل.*کل سایت.*LCP.*INP.*CLS/,
  );
  await verifyCruxReport(report.summary!);
  expect(fetchMock).toHaveBeenCalledTimes(2);
  for (const [url, options] of fetchMock.mock.calls) {
    expect(url instanceof URL ? url.href : url).toBe(
      "https://chromeuxreport.googleapis.com/v1/records:queryRecord",
    );
    expect(new Headers(options?.headers).get("x-goog-api-key")).toBe(
      "test-only-crux",
    );
  }
  await quick("b");
  await runner.drain(scope, config);
  expect(probe).toHaveBeenCalledTimes(1);
  expect((await show()).balance).toBe(29);
});
it("does not charge a failed direct check, a retry or an empty wallet", async () => {
  probe.mockRejectedValue(new Error("network"));
  await quick("a");
  const config = await provider.config();
  await runner.drain(scope, config);
  vi.setSystemTime(now + 20000);
  await runner.drain(scope, config);
  expect((await show()).balance).toBe(30);
  expect((await show()).probe).toBeUndefined();
  await client.execute("UPDATE billing_customer_status SET credit_balance=0");
  await quick("b");
  await runner.drain(scope, config);
  expect((await show()).last?.labError?.code).toBe("credit");
  expect(probe).toHaveBeenCalledTimes(2);
  expect(fetchMock).not.toHaveBeenCalled();
});

it("reports a confirmed CrUX coverage gap without inventing metrics or billing twice", async () => {
  probe.mockResolvedValueOnce({
    ms: 800,
    download: 1300,
    bytes: 100,
    redirects: 0,
    at: new Date(now).toISOString(),
  });
  fetchMock.mockResolvedValueOnce(missing()).mockResolvedValueOnce(missing());
  await quick("missing");
  await runner.drain(scope, await provider.config());
  const result = await show();
  expect(result.balance).toBe(29);
  expect(result.field).toBeUndefined();
  expect(result.summary?.readings.join(" ")).toContain("پوشش CrUX · موبایل");
  expect(result.summary?.readings.join(" ")).not.toContain("LCP");
  const { projectSummary } = await import("./summary");
  expect(await projectSummary("p")).toEqual(result.summary);
});

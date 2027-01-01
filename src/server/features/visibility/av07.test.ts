import { execFileSync } from "node:child_process";
import { it, expect, vi } from "vitest";
import { fixtureDb } from "./fixture-db";
import { profile, owner } from "./fixture";
import { resolve } from "./scope";
import { run, report, preview, history } from "./audits";
import { save, current } from "./store";
import { tools } from "./tools";
import { observer } from "./collect";
import { exportReport } from "./export";
it("AV-07 فارسی • ممیزی دو خزش و گزارش بدون شبکه، برداشت یا نشت داده", async () => {
  const network = vi
    .spyOn(globalThis, "fetch")
    .mockRejectedValue(Error("offline"));
  try {
    const c = await resolve(owner, true),
      db = fixtureDb();
    const v = await save(c, profile, 0);
    const origin = "https://example.com",
      url = origin + "/";
    expect(await observer("p", origin, "v")).toBeUndefined();
    const capture = await observer("p", origin, "u");
    expect(capture).toBeDefined();
    const visible = capture?.(url, "<h1>چکاد بام</h1><p>طراحی سایت</p>");
    for (const [id, body] of [
      ["first", "User-agent: OAI-SearchBot\\nDisallow: /"],
      ["second", "User-agent: OAI-SearchBot\\nAllow: /"],
    ]) {
      const config = JSON.stringify({
        crawl: {
          robots: body.replaceAll("\\n", "\n"),
          robotsStatus: 200,
          seen: [origin + "/not-crawled"],
          edges: { [origin + "/about"]: [url] },
          visibility: { [url]: visible },
        },
      });
      db.prepare(
        "INSERT INTO audits(id,project_id,started_by_user_id,start_url,status,config,completed_at) VALUES(?,'p','u',?,'completed',?,?)",
      ).run(id, url, config, id === "first" ? "2026-12-01" : "2026-12-02");
      db.prepare(
        "INSERT INTO audit_pages(id,audit_id,url,status_code,word_count,fetch_class) VALUES(?,?,?,200,25,'ok')",
      ).run("page" + id, id, url);
    }
    const first = await run(c, "first", v.id, "one");
    expect(first.report.urls).not.toContain(origin + "/not-crawled");
    expect(
      first.report.runs[0].rows.find((r) => r.rule === 5 && r.url === url)
        ?.state,
    ).toBe("pass");
    expect(first.report.runs[0].critical).toBe(true);
    expect(first.report.runs[0].rows[0].evidence).toContain("خط 2");
    expect((await run(c, "first", v.id, "one")).id).toBe(first.id);
    await expect(run(c, "second", v.id, "one")).rejects.toThrow("CONFLICT");
    const latest = await run(c, "second", v.id, "two");
    expect(latest.report.runs[0].critical).toBe(false);
    expect((await report(c, first.id)).runs[0].critical).toBe(true);
    expect((await history(c)).length).toBe(2);
    const sample = await preview(c);
    expect(sample.latest).not.toBeNull();
    const f = {
      agent: "OAI-SearchBot",
      level: "critical",
      state: "fail",
      path: "",
    };
    expect((await exportReport(c, first.id, f)).split("\n")).toHaveLength(2);
    expect(
      (await tools(c, latest.id)).some((x) => x.name === "brand.txt"),
    ).toBe(true);
    const other = await resolve({
      userId: "v",
      role: "member",
      projectId: "q",
      organizationId: "b",
    });
    await expect(report(other, first.id)).rejects.toThrow("NOT_FOUND");
    await expect(exportReport(other, first.id, f)).rejects.toThrow("FORBIDDEN");
    await expect(run(c, "foreign", v.id, "bad")).rejects.toThrow("NOT_FOUND");
    expect(network).not.toHaveBeenCalled();
    expect(db.prepare("SELECT count(*) n FROM billing_usage").get()?.n).toBe(0);
    db.exec("DELETE FROM member WHERE id='ma'");
    expect(await observer("p", origin, "u")).toBeUndefined();
    await expect(resolve(owner, true)).rejects.toThrow("FORBIDDEN");
    if (process.env.AV_E2E === "1")
      execFileSync(process.execPath, ["e2e/ai-visibility.smoke.mjs"], {
        input: JSON.stringify({
          profile: await current(c),
          first,
          latest,
          drafts: sample.drafts,
        }),
        timeout: 65000,
        windowsHide: true,
      });
    db.exec("DELETE FROM projects WHERE id='p'");
    expect(await history(c)).toEqual([]);
  } finally {
    network.mockRestore();
  }
});

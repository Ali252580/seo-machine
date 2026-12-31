import { vi, expect, it } from "vitest";
import { lab, field, missing, json } from "./samples.test-utils";
import {
  client,
  fetchMock,
  rows,
  store,
  jobs,
  runner,
  api,
  actions,
  provider,
  scope,
  now,
  user,
  show,
} from "./workflow.test-utils";
import { day } from "@/shared/speed/monitor";
import { defaults } from "@/shared/speed/model";
const root = "https://example.org/";
async function enqueue(explicit = true, request = "a") {
  const page = (await show()).pages[0];
  return store.update(scope, (v) =>
    jobs.manual(
      v,
      page,
      { device: "mobile", request, explicit },
      "u",
      Date.now(),
    ),
  );
}
async function run(explicit = true, request = "a") {
  await enqueue(explicit, request);
  await runner.drain(scope, await provider.config());
  return show();
}
it("shows a stored zero score without an external call and never borrows a device", async () => {
  await client.executeMultiple(
    `INSERT INTO audits VALUES ('audit','p','2026-12-01','completed');INSERT INTO audit_pages VALUES('page','audit','https://example.org/',200,NULL,NULL);INSERT INTO audit_lighthouse_results VALUES('page','audit','mobile',0,2100,0,NULL,NULL);`,
  );
  const result = await show();
  expect(result.current?.lab?.score).toBe(0);
  expect(result.summary?.weak).toBe(1);
  const { projectSummary } = await import("./summary");
  expect(await projectSummary("p")).toEqual(result.summary);
  expect(result.current?.lab?.findings).toEqual([]);
  expect(
    (await api.report({ projectId: "p", device: "desktop" }, user, true))
      .current,
  ).toBeNull();
  expect(fetchMock).not.toHaveBeenCalled();
});
it("runs one job and one real ledger debit, stores evidence, rechecks and requires explicit closure", async () => {
  const ids = await Promise.all([enqueue(), enqueue()]);
  expect(ids[0]).toBe(ids[1]);
  fetchMock.mockResolvedValueOnce(lab()).mockResolvedValueOnce(field());
  const c = await provider.config();
  await Promise.all([runner.drain(scope, c), runner.drain(scope, c)]);
  const r = await show();
  expect(r.last?.phase).toBe("complete");
  expect(r.balance).toBe(29);
  expect(fetchMock).toHaveBeenCalledTimes(2);
  expect(JSON.stringify(r)).not.toMatch(/do-not-save|test-only-/);
  const shot = r.current,
    f = shot.lab!.findings[0];
  const proof = [{ shot: shot.id, finding: f.id }];
  await actions.saveActions(scope, proof, "u");
  await actions.saveActions(scope, proof, "u");
  const [d] = await api.today(scope);
  expect(await api.today(scope)).toHaveLength(1);
  await expect(
    actions.saveActions(await store.scopeFor("other"), proof, "u"),
  ).rejects.toThrow();
  await actions.changeAction(scope, d.id, d.revision, "u", "assign");
  await actions.changeAction(scope, d.id, d.revision + 1, "u", "done");
  await expect(enqueue(true, "b")).rejects.toThrow();
  vi.setSystemTime(now + 310000);
  fetchMock.mockResolvedValueOnce(json({ error: "no" }, 403));
  const failed = await run(true, "b");
  expect(failed.current?.lab?.score).toBe(62);
  expect(failed.last?.labError?.code).toBe("forbidden");
  expect(failed.balance).toBe(29);
  expect(failed.actions[0].state).toBe("verifying");
  vi.setSystemTime(now + 650000);
  fetchMock.mockResolvedValueOnce(lab(0.91, true));
  const retest = await run(true, "c");
  expect(retest.before?.lab?.score).toBe(62);
  expect(retest.current?.lab?.score).toBe(91);
  expect(retest.field?.at).toBe(r.field?.at);
  expect(retest.actions[0].observation).toBe("در بازآزمایی دیده نشد");
  expect(retest.actions[0].state).toBe("verifying");
  await actions.changeAction(
    scope,
    d.id,
    retest.actions[0].revision,
    "u",
    "verify",
  );
  expect((await api.today(scope))[0].state).toBe("verified");
  expect((await run(false, "d")).balance).toBe(28);
  expect(fetchMock).toHaveBeenCalledTimes(4);
});
it.each(["origin", "missing", "forbidden", "unconfigured"])(
  "isolates CrUX %s from lab results",
  async (mode) => {
    fetchMock.mockResolvedValueOnce(lab());
    if (mode === "unconfigured") vi.stubEnv("CRUX_API_KEY", "");
    else if (mode === "forbidden")
      fetchMock.mockResolvedValueOnce(json({}, 403));
    else
      fetchMock
        .mockResolvedValueOnce(missing())
        .mockResolvedValueOnce(mode === "origin" ? field(true) : missing());
    const r = await run();
    expect(r.last?.lab?.score).toBe(62);
    if (mode === "origin") expect(r.field?.scope).toBe("origin");
    else expect(r.last?.fieldError?.code).toBe(mode);
    expect(fetchMock).toHaveBeenCalledTimes(
      mode === "unconfigured" ? 1 : mode === "forbidden" ? 2 : 3,
    );
  },
);
it("uses Retry-After and keeps failed or over-quota jobs free", async () => {
  fetchMock
    .mockResolvedValueOnce(
      new Response("", { status: 429, headers: { "Retry-After": "900" } }),
    )
    .mockResolvedValueOnce(field());
  const r = await run();
  expect(r.last?.labError?.retry).toBe(new Date(now + 900000).toISOString());
  expect(r.balance).toBe(30);
  expect(r.used).toBe(1);
  expect(r.field?.scope).toBe("page");
});
it("reserves once per retry and only bills the successful attempt", async () => {
  fetchMock
    .mockRejectedValueOnce(new DOMException("Timeout", "TimeoutError"))
    .mockResolvedValueOnce(field());
  const r = await run();
  expect(r.job?.tries).toBe(1);
  vi.setSystemTime(now + 20000);
  fetchMock.mockResolvedValueOnce(lab(0.9));
  await runner.drain(scope, await provider.config());
  expect(await show()).toMatchObject({ balance: 29, used: 2, active: 0 });
});
it("enforces membership, quota under contention and domain scoping", async () => {
  const c = await provider.config();
  const caps = { ...c.caps, project: 2 };
  const spend = await Promise.all(
    Array.from({ length: 6 }, () => store.quota("p", "psi", caps)),
  );
  expect(spend.filter((x) => !x)).toHaveLength(2);
  await enqueue();
  await client.execute("UPDATE member SET role='member'");
  await runner.drain(scope, c);
  expect(fetchMock).not.toHaveBeenCalled();
  await client.execute("UPDATE projects SET domain='new.org'");
  expect((await show()).last).toBeNull();
});
it("does not charge empty accounts or spend blocked budgets", async () => {
  await client.execute("UPDATE billing_customer_status SET credit_balance=0");
  fetchMock.mockResolvedValueOnce(field());
  const r = await run();
  expect(r.last?.labError?.code).toBe("credit");
  expect(r.used).toBe(0);
  expect(r.balance).toBe(0);
});
it("schedules just once despite two ticks, groups evidence, cancels and fences a disconnected account", async () => {
  await client.execute(
    "INSERT INTO gsc_connections VALUES ('a','p','sc-domain:example.org','g','u')",
  );
  const connectedScope = await store.scopeFor("p");
  rows.mockResolvedValue(
    [
      root + "a",
      root + "b",
      root + "b",
      "https://not-example.org/",
      root + "?token=test",
    ].map((url, i) => ({ keys: [url], clicks: 30 - i, impressions: i })),
  );
  await store.update(connectedScope, (v) =>
    jobs.configure(v, { ...defaults, enabled: true, count: 2 }, "u", now),
  );
  vi.setSystemTime(now + day);
  const c = await provider.config();
  await Promise.all(
    [1, 2].map(() => jobs.scheduleProject(connectedScope, c, Date.now(), true)),
  );
  expect((await store.load(connectedScope)).jobs).toHaveLength(2);
  fetchMock
    .mockResolvedValueOnce(lab(0.63, false, root + "a"))
    .mockResolvedValueOnce(missing())
    .mockResolvedValueOnce(missing())
    .mockResolvedValueOnce(lab(0.64, false, root + "b"))
    .mockResolvedValueOnce(missing());
  await runner.drain(connectedScope, c);
  const result = await show();
  expect(result.weekly?.pages).toHaveLength(2);
  expect(result.groups).toHaveLength(1);
  const proof = result.groups[0].items.map((i) => ({
    shot: i.shot,
    finding: i.finding.id,
  }));
  await actions.saveActions(connectedScope, proof, "u");
  await actions.saveActions(connectedScope, proof, "u");
  expect(await api.today(connectedScope)).toHaveLength(2);
  vi.setSystemTime(now + 8 * day);
  await jobs.scheduleProject(connectedScope, c, Date.now(), true);
  await store.update(connectedScope, (v) =>
    jobs.configure(v, { ...v.settings, enabled: false }, "u", Date.now()),
  );
  await runner.drain(connectedScope, c);
  expect(fetchMock).toHaveBeenCalledTimes(5);
  await client.execute("DELETE FROM gsc_connections");
  expect((await show()).actions).toEqual([]);
});
it("does not close a task for missing or incomparable evidence", async () => {
  fetchMock.mockResolvedValueOnce(lab()).mockResolvedValueOnce(field());
  const before = (await run()).current.lab!;
  const empty = { ...before, findings: [], passed: [] };
  const id = before.findings[0].id;
  expect(actions.observation(before, empty, "js", id)).toContain("کافی");
  expect(
    actions.observation(
      before,
      { ...empty, device: "desktop", passed: ["js"] },
      "js",
      id,
    ),
  ).toContain("نیست");
  expect(actions.observation(before, before, "js", id)).toContain("همچنان");
  expect(
    actions.observation(before, { ...empty, passed: ["js"] }, "js", id),
  ).toContain("دیده نشد");
});

it("runs weekly comparisons with a paid independent confirmation, read state and recovery in final reports", async () => {
  await store.update(scope, (v) =>
    jobs.configure(v, { ...defaults, enabled: true, count: 1 }, "u", now),
  );
  const cfg = await provider.config();
  async function round(index: number, score: number) {
    vi.setSystemTime(now + (1 + 7 * index) * day);
    await jobs.scheduleProject(scope, cfg, Date.now(), true);
    fetchMock.mockResolvedValueOnce(lab(score)).mockResolvedValueOnce(field());
    await runner.drain(scope, cfg);
    return show();
  }
  expect((await round(0, 0.7)).summary).toMatchObject({
    open: 0,
    waiting: 0,
    weak: 1,
  });
  await round(1, 0.74);
  const before = await round(2, 0.62);
  expect(before.summary).toMatchObject({ waiting: 1, open: 0 });
  expect(before.job?.kind).toBe("confirm");
  const time = Date.now();
  vi.setSystemTime(time + 299999);
  await runner.drain(scope, cfg);
  expect((await show()).active).toBe(1);
  vi.setSystemTime(time + 300001);
  fetchMock.mockResolvedValueOnce(lab(0.61));
  await runner.drain(scope, cfg);
  const current = await show();
  expect(current.summary).toMatchObject({ waiting: 0, open: 1 });
  expect(current.balance).toBe(26);
  expect(current.summary?.rows[0].confirmation).toBeTruthy();
  await store.update(scope, (v) => {
    v.alerts[0].seen = true;
  });
  const { projectSummary } = await import("./summary");
  expect(await projectSummary("p")).toEqual(current.summary);
  expect((await round(3, 0.7)).summary?.open).toBe(1);
  expect((await round(4, 0.75)).summary).toMatchObject({
    open: 0,
    improved: 1,
  });
  expect((await show()).balance).toBe(24);
});

it("isolates malformed control data, ignores foreign evidence and still processes other projects", async () => {
  await enqueue();
  await client.execute(
    "INSERT INTO project_context_sections(project_id,key,content) VALUES ('invalid','system:speed:v1','bad json')",
  );
  fetchMock.mockResolvedValueOnce(lab()).mockResolvedValueOnce(field());
  expect(await runner.tickSpeed()).toEqual({ due: 1, failed: 1 });
  const shot = (await show()).current;
  expect(shot.lab?.score).toBe(62);
  await client.execute(
    "INSERT INTO projects VALUES('different','org','example.org',NULL)",
  );
  const other = await store.scopeFor("different");
  expect(await store.shots(other, [shot.id])).toEqual([]);
  await expect(
    actions.saveActions(
      other,
      [{ shot: shot.id, finding: shot.lab!.findings[0].id }],
      "u",
    ),
  ).rejects.toThrow();
  expect((await show()).balance).toBe(29);
});

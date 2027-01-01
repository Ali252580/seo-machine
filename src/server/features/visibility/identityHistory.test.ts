import { it, expect, vi } from "vitest";
import { fixtureDb } from "./fixture-db";
import { visibility } from "../reports/finalVisibility";
import { resolve } from "./scope";
import { save } from "./store";
import { profile, owner } from "./fixture";
import { observe } from "./observe";
import { run } from "./audits";
import { identityHistory, recheck } from "./identityHistory";
import {
  condition,
  track,
  evidence,
  type Check,
} from "@/shared/visibility/identity";
const network = vi.hoisted(() => vi.fn());
vi.mock("@/server/lib/audit/node-fetch", () => ({ nodePageFetch: network }));
const url = "https://example.com/";
const html = (id: string) =>
  '<h1>چکاد بام</h1><script type="application/ld+json">' +
  JSON.stringify({
    "@graph": [{ "@type": "Organization", name: "چکاد بام", "@id": id }],
  }) +
  "</script>";
it("distinguishes a matching id, a different id, no evidence, and regressions", () => {
  const check = (day: number, id: string): Check => ({
    at: "2026-11-0" + day,
    url,
    source: "crawl",
    proof: evidence(url, observe(html(id), url, profile, "v")),
  });
  const a = check(1, "#brand"),
    b = check(2, "#organization"),
    c = check(3, "#other");
  expect(a.proof?.ids).toEqual([url + "#brand"]);
  const blog = {
    ...a,
    url: url + "blog/",
    proof: { ...a.proof!, url: url + "blog/" },
  };
  expect(track([a, blog]).map((x) => x.state)).toEqual([
    "consistent",
    "consistent",
  ]);
  expect(
    track([a, { ...blog, proof: { ...blog.proof, identity: "conflict" } }])[1]
      .state,
  ).toBe("open");
  expect(track([b, blog])[1].state).toBe("open");
  expect(track([a, b])[0].state).toBe("fixed");
  expect(track([a, a])[0].timeline).toHaveLength(1);
  expect(track([a, b, c])[0].state).toBe("returned");
  expect(track([a, { ...b, proof: null }])[0].state).toBe("pending");
  expect(condition({ ...b.proof!, ids: undefined })).toBe("legacy");
  expect(condition({ ...b.proof!, ids: [] })).toBe("noId");
  expect(check(1, "https://example.com/?token=secret").proof?.ids).toEqual([]);
  expect(check(1, "javascript:alert(1)").proof?.ids).toEqual([]);
});
it("compares two real crawl records and persists targeted checks only for authorized pages", async () => {
  const c = await resolve(owner, true);
  const v = await save(c, profile, 0);
  const db = fixtureDb();
  for (const id of ["1", "2"]) {
    const proof = observe(
      html(id === "1" ? "#brand" : "#organization"),
      url,
      profile,
      v.id,
    );
    const config = JSON.stringify({
      crawl: {
        robots: "User-agent: *",
        robotsStatus: 200,
        visibility: { [url]: proof },
      },
    });
    db.prepare(
      "INSERT INTO audits(id,project_id,started_by_user_id,start_url,status,config,completed_at) VALUES(?,'p','u',?,'completed',?,?)",
    ).run(id, url, config, "2026-01-0" + id);
    db.prepare(
      "INSERT INTO audit_pages(id,audit_id,url,status_code,word_count,fetch_class) VALUES(?,?,?,200,25,'ok')",
    ).run("page" + id, id, url);
  }
  const base = await run(c, "1", v.id, "once");
  const get = async () =>
    (await identityHistory(c, base.id, v.id)).find((r) => r.latest.url === url);
  expect((await get())?.state).toBe("fixed");
  await expect(
    recheck({ ...c, manage: false }, base.id, v.id, url),
  ).rejects.toThrow("FORBIDDEN");
  await expect(recheck(c, base.id, v.id, url + "not-sampled")).rejects.toThrow(
    "NOT_FOUND",
  );
  await expect(recheck(c, base.id, v.id, "https://other.ir/")).rejects.toThrow(
    "FORBIDDEN",
  );
  await expect(identityHistory(c, base.id, "obsolete")).rejects.toThrow(
    "CONFLICT",
  );
  expect(network).not.toHaveBeenCalled();
  network.mockResolvedValueOnce(new Response("User-agent: *\nDisallow: /"));
  await expect(recheck(c, base.id, v.id, url)).rejects.toThrow("FORBIDDEN");
  expect((await get())?.state).toBe("fixed");
  network
    .mockResolvedValueOnce(new Response("", { status: 404 }))
    .mockResolvedValueOnce(
      new Response(html("#other"), {
        headers: { "content-type": "text/html" },
      }),
    );
  await recheck(c, base.id, v.id, url);
  expect((await get())?.state).toBe("returned");
  expect((await visibility(c)).body).toContain("پیگیری هویت برند");
  expect(await recheck(c, base.id, v.id, url)).toEqual({ cached: true });
  expect(network).toHaveBeenCalledTimes(3);
});

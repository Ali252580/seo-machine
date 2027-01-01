import { expect, it, vi } from "vitest";
import { fixtureDb } from "../visibility/fixture-db";
import { compare, versions } from "./services/CompareService";
import { compareFinals } from "./compareFinals";
import { finalDocument, type Section } from "./finalDocument";
import type { SlowSummary } from "@/shared/speed/summary";
vi.mock("cloudflare:workers", () => ({ env: { DATABASE_PROVIDER: "d1" } }));
const part: Section = {
  level: "review",
  title: "عملکرد جست‌وجو در گوگل",
  body: "۱٬۰۰۰ کلیک و ۲٬۰۰۰ نمایش با نرخ کلیک ۵۰٪ و میانگین رتبهٔ ۳٫۲ · ۲۸ روز قبل",
  next: "بررسی <عنوان>",
  at: "2026-12-01",
};
const make = (p: Partial<Section> = {}, host = "example.com") =>
  finalDocument(host, "2026-12-21", [{ ...part, ...p }], null).html;
it("compares real saved markup, localized metrics and directions without interpreting text as HTML", () => {
  const result = compareFinals(
    make(),
    make({ level: "available", body: part.body.replace("۱٬۰۰۰", "۹۵۰") }),
  );
  expect(result.rows?.[0]).toMatchObject({
    kind: "changed",
    metrics: [],
    reason: expect.stringContaining("قدیمی") as unknown,
    before: { next: "بررسی <عنوان>" },
  });
  expect(
    compareFinals(make(), make({ level: "critical" })).rows?.[0].kind,
  ).toBe("changed");
  expect(compareFinals(make(), make({ level: "old" })).rows?.[0]).toMatchObject(
    { kind: "gap", metrics: [] },
  );
  expect(compareFinals(make({ level: "error" }), make()).rows?.[0].kind).toBe(
    "restored",
  );
  expect(compareFinals(make(), make({ at: "2026-12-03" })).rows?.[0].kind).toBe(
    "dated",
  );
  expect(compareFinals(make(), make()).rows?.[0].kind).toBe("same");
  expect(
    compareFinals(make(), make({ title: "سرعت" })).rows?.map((r) => r.kind),
  ).toEqual(["added", "absent"]);
  expect(compareFinals(make(), make({}, "other.ir")).issue).toBe("site");
  expect(compareFinals(make(), "<script>bad()</script>").issue).toBe("format");
});
it("matches the old empty speed heading with the populated speed chapter", () => {
  const rows = compareFinals(
    make({ title: "سرعت سایت", level: "missing" }),
    make({ title: "سرعت سایت و تجربهٔ کاربر" }),
  ).rows;
  expect(rows).toHaveLength(1);
  expect(rows?.[0].kind).toBe("restored");
});
it("detects changes to device readings even with the same headline", () => {
  const speed = (v: string) =>
    finalDocument(
      "example.com",
      "2026-12-21",
      [{ ...part, title: "سرعت سایت و تجربهٔ کاربر" }],
      {
        headline: "ثابت",
        asOf: "امروز",
        quality: "کامل",
        weekly: "هفتگی",
        readings: ["PageSpeed · موبایل · " + v],
        rows: [],
        latest: null,
        open: 0,
        waiting: 0,
        weak: 0,
        improved: 0,
      } satisfies SlowSummary,
    ).html;
  expect(compareFinals(speed("۶۰"), speed("۷۰")).rows?.[0].kind).toBe(
    "changed",
  );
});
it("reads only this project's finals in chronological order, independent of selection order", async () => {
  const db = fixtureDb();
  for (const id of ["1", "2", "3", "4"]) {
    db.prepare(
      "INSERT INTO reports(id,project_id,title,summary,html,skill,created_by,created_by_user_id,size_bytes,created_at,updated_at) VALUES(?,?,?,'',?,?,'OpenSEO','u',100,?,?)",
    ).run(
      id,
      id === "3" ? "q" : "p",
      id,
      make({ level: id === "1" ? "critical" : "review" }),
      id === "4" ? "other" : "seo-final",
      "2026-12-0" + id,
      "2026-12-04",
    );
  }
  expect((await versions("p", 0)).items.map((r) => r.id)).toEqual(["2", "1"]);
  expect((await compare("p", ["2", "1"])).rows?.[0].kind).toBe("changed");
  for (const id of ["1", "3", "4"])
    await expect(compare("p", ["1", id])).rejects.toThrow("NOT_FOUND");
});

it("compares disjoint complete windows on the same property including zero and hides legacy deltas", async () => {
  const { encodeEvidence } = await import("./evidence");
  async function snapshot(month: string, scope = "one", coverage = 1) {
    const { comment } = await encodeEvidence(
      "example.com",
      [
        {
          ...part,
          metrics: {
            source: "GSC",
            scope,
            start: "2026-" + month + "-01",
            end: "2026-" + month + "-28",
            coverage,
            units: ["click", "view", "ctr", "position"],
            values: [month === "10" ? 0 : 10, 500, 2, 4],
          },
        },
      ],
      null,
    );
    return make() + comment;
  }
  const old = await snapshot("10");
  expect(
    compareFinals(old, await snapshot("11")).rows?.[0].metrics[0],
  ).toMatchObject({ from: 0, to: 10, delta: 10 });
  for (const s of [
    old,
    await snapshot("11", "two"),
    await snapshot("11", "one", 0.5),
    make(),
  ])
    expect(compareFinals(old, s).rows?.[0].metrics).toEqual([]);
});

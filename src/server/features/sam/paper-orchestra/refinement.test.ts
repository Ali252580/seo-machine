import { expect, it, vi } from "vitest";
import { acceptRevision, refineArticle } from "./refinement";
const scores = {
  overall: 7,
  evidence: 9,
  clarity: 7,
  coverage: 8,
  coherence: 8,
};
const issue = { id: "B1", problem: "تکرار" };
const baseline = JSON.stringify({ scores, issues: [issue] });
const draft =
  "<p>عبارت تکراری</p><h2>موضوع</h2><p>" +
  "متن مستند ".repeat(91) +
  '</p><h2>کاربردها</h2><p><a href="https://example.com/">راهنما</a></p>';
const revised = "متن روشن و دقیق";
function turns(after: typeof scores, text = revised) {
  return vi
    .fn<Parameters<typeof refineArticle>[2]>()
    .mockResolvedValueOnce(baseline)
    .mockResolvedValueOnce(
      JSON.stringify({
        edits: [
          { id: "B1", text },
          { id: "B5", text: "حذف پیوند" },
        ],
      }),
    )
    .mockResolvedValueOnce(JSON.stringify({ scores: after, issues: [] }));
}
it("runs a blind second review with identical evidence and preserves links", async () => {
  const call = turns({ ...scores, clarity: 9 });
  const result = await refineArticle(draft, { brief: "منبع" }, call);
  expect(result.review).toEqual({ status: "revised", changes: 1 });
  expect(result.text).toEqual(draft.replace("عبارت تکراری", revised));
  expect(call.mock.calls.map((c) => c[0])).toEqual([
    "baseline",
    "edit",
    "verify",
  ]);
  const [, system, prompt] = call.mock.calls[2];
  expect(system).toBe(call.mock.calls[0][1]);
  expect(JSON.parse(call.mock.calls[1][2])).toMatchObject({
    targets: [expect.objectContaining({ id: "B1", next: "موضوع" })],
  });
  expect(prompt).toContain("منبع");
  expect(prompt).toContain(revised);
  expect(prompt).not.toContain("scores");
});
it("compares gains and drops on ties, prioritizing evidence", () => {
  expect(acceptRevision(scores, { ...scores, overall: 8, evidence: 8 })).toBe(
    false,
  );
  expect(acceptRevision(scores, { ...scores, overall: 6, coverage: 10 })).toBe(
    false,
  );
  expect(acceptRevision(scores, { ...scores, clarity: 8, coverage: 6 })).toBe(
    false,
  );
  expect(acceptRevision(scores, { ...scores, clarity: 9, coverage: 6 })).toBe(
    true,
  );
});
it.each([
  "<script>alert(1)</script>",
  "برای پاسخ به پرسش «موضوع چیست؟» باید از تعریف ساده شروع کرد",
  "ادعا با عدد ۲۹",
  "https://example.com",
  "",
])("rejects unsafe or destructive edits %s", async (text) => {
  const result = await refineArticle(draft, {}, turns(scores, text));
  expect(result.text).toBe(draft);
});
it("keeps the original when scores drop or verification is unavailable", async () => {
  const call = turns({ ...scores, overall: 4 });
  expect((await refineArticle(draft, {}, call)).review.status).toBe("reverted");
  const invalid = vi
    .fn()
    .mockResolvedValueOnce(baseline)
    .mockResolvedValueOnce(
      JSON.stringify({ edits: [{ id: "B1", text: revised }] }),
    )
    .mockResolvedValueOnce("invalid");
  expect(await refineArticle(draft, {}, invalid)).toMatchObject({
    text: draft,
    review: { status: "unavailable" },
  });
});
it("does not spend on a rewrite without findings", async () => {
  const call = vi
    .fn()
    .mockResolvedValue(JSON.stringify({ scores, issues: [] }));
  expect((await refineArticle(draft, {}, call)).review.status).toBe(
    "unchanged",
  );
  expect(call).toHaveBeenCalledTimes(1);
});

it("isolates rejected markup from valid edits and verifies the remaining text", async () => {
  const call = vi
    .fn()
    .mockResolvedValueOnce(
      JSON.stringify({ scores, issues: [issue, { id: "B2", problem: "کلی" }] }),
    )
    .mockResolvedValueOnce(
      JSON.stringify({
        edits: [
          { id: "B1", text: revised },
          { id: "B2", text: "<strong>تغییر</strong>" },
        ],
      }),
    )
    .mockResolvedValueOnce(
      JSON.stringify({ scores: { ...scores, overall: 8 }, issues: [] }),
    );
  const result = await refineArticle(draft, {}, call);
  expect(result.text).toBe(draft.replace("عبارت تکراری", revised));
  expect(result.review.changes).toBe(1);
  expect(call).toHaveBeenCalledTimes(3);
});

it("repairs a missed untranslated quote through the existing reviewer without altering links", async () => {
  const html = draft
    .replace("عبارت تکراری", "بام سبز با «limited plant diversity»")
    .replace("<h2>موضوع", "<h2>B2 موضوع");
  const call = vi
    .fn()
    .mockResolvedValueOnce(JSON.stringify({ scores, issues: [] }))
    .mockResolvedValueOnce(
      JSON.stringify({
        edits: [
          { id: "B1", text: "بام سبز گسترده معمولاً تنوع گیاهی کمتری دارد." },
        ],
      }),
    )
    .mockResolvedValueOnce(
      JSON.stringify({ scores: { ...scores, clarity: 9 }, issues: [] }),
    );
  const result = await refineArticle(html, {}, call);
  expect(result.review.status).toBe("revised");
  expect(result.text).toContain("<h2>موضوع</h2>");
  expect(result.text).not.toContain("plant diversity");
  expect(result.text).toContain('href="https://example.com/"');
});

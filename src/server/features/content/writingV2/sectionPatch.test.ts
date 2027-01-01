import { expect, it } from "vitest";
import { garden } from "../../../../../e2e/fixtures/articleExample";
import type { LiveInput } from "@/shared/liveWriting";
it("replaces exactly the requested section, preserving its neighbors and heading", async () => {
  const { draft, plan } = garden();
  plan.outline[0].locked = false;
  const input: LiveInput = {
    title: draft.title,
    plan,
    mode: "patch",
    keyword: "روف گاردن",
    projectId: crypto.randomUUID(),
    requestId: crypto.randomUUID(),
    sources: [],
    brief: plan.value,
  };
  const { mergePatch } = await import("./contract");
  const row = {
    ...draft.blocks[1],
    text:
      draft.blocks[1].text +
      "\nدر این نمونه، برنامهٔ نگهداری را با مدیر ساختمان مرور کنید.",
  };
  const target = {
    ...input,
    existing: draft,
    target: { block: "B2", line: 0, section: true },
  };
  const patch = { ...draft, blocks: [row] };
  const result = mergePatch(target, patch);
  expect(result.blocks[0]).toEqual(draft.blocks[0]);
  expect(result.blocks[1]).toEqual(row);
  expect(() =>
    mergePatch(target, {
      ...patch,
      blocks: [{ ...row, text: "تیتر جایگزین\nمتن دیگر" }],
    }),
  ).toThrow();
});

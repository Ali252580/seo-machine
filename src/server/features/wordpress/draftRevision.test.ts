import { it, expect, vi } from "vitest";
import { changeDraft, version } from "./draftRevision";
it("AT23/24 rejects stale or unapproved changes and restores the original draft with separate consent", async () => {
  const initial = {
    id: 1,
    title: "A",
    content: "abc",
    site: "https://site.test",
    status: "draft" as const,
    modified: "1",
  };
  let current = initial;
  const write = vi.fn(
    async (next: Pick<typeof initial, "title" | "content" | "status">) =>
      (current = { ...current, ...next }),
  );
  const request = {
    approved: true,
    read: async () => current,
    write,
    expected: version(initial),
    next: { title: "B", content: "123" },
  };
  await expect(changeDraft({ ...request, approved: false })).rejects.toThrow();
  const result = await changeDraft(request);
  await expect(changeDraft(request)).rejects.toThrow();
  await changeDraft({
    ...request,
    expected: version(result.after),
    next: result.before,
  });
  expect(current).toEqual(initial);
  expect(write).toHaveBeenCalledTimes(2);
  expect(write.mock.calls.every(([x]) => x.status === "draft")).toBe(true);
});

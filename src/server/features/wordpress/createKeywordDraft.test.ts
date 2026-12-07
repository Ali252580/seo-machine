import { beforeEach, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ list: vi.fn(), create: vi.fn() }));
vi.mock("./WordPressService", () => ({
  listWordPressPages: mocks.list,
  createWordPressDraft: mocks.create,
}));
import { createKeywordDraft } from "./createKeywordDraft";

beforeEach(() => vi.resetAllMocks());
it("does not create a draft if a matching page appears after the initial check", async () => {
  const existing = { id: 12, kind: "post" };
  mocks.list.mockResolvedValue([existing]);
  expect(
    await createKeywordDraft("p", "بام سبز", "عنوان", "متن", "slug", "post"),
  ).toEqual({ existing: true, page: existing });
  expect(mocks.list).toHaveBeenCalledWith("p", "بام سبز");
  expect(mocks.create).not.toHaveBeenCalled();
});
it("creates a draft only when the keyword check finds no related content", async () => {
  mocks.list.mockResolvedValue([]);
  mocks.create.mockResolvedValue({ existing: false, page: { id: 13 } });
  await createKeywordDraft("p", "بام سبز", "عنوان", "متن", "slug", "post");
  expect(mocks.create).toHaveBeenCalledWith(
    "p",
    "عنوان",
    "متن",
    "slug",
    "post",
  );
});
it("does not create a draft if the keyword check fails", async () => {
  mocks.list.mockRejectedValue(new Error("unavailable"));
  await expect(
    createKeywordDraft("p", "بام سبز", "عنوان", "متن", "slug", "post"),
  ).rejects.toThrow("unavailable");
  expect(mocks.create).not.toHaveBeenCalled();
});
it("continues only past explicitly reviewed published matches and still blocks a new match or CMS draft", async () => {
  const known = { link: "https://site.test/service", status: "publish" };
  const fresh = { ...known, link: known.link + "-new" };
  mocks.list.mockResolvedValue([known]);
  await createKeywordDraft("p", "term", "title", "body", "slug", "post", [
    known.link,
  ]);
  expect(mocks.create).toHaveBeenCalledOnce();
  mocks.list.mockResolvedValue([known, fresh]);
  expect(
    await createKeywordDraft("p", "term", "title", "body", "slug", "post", [
      known.link,
    ]),
  ).toEqual({ existing: true, page: fresh });
  const draft = { ...known, status: "draft" };
  mocks.list.mockResolvedValue([draft]);
  expect(
    await createKeywordDraft("p", "term", "title", "body", "slug", "post", [
      known.link,
    ]),
  ).toEqual({ existing: true, page: draft });
  expect(mocks.create).toHaveBeenCalledOnce();
});

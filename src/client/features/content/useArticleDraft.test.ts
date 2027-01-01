import { afterEach, expect, it, vi } from "vitest";
import {
  articleDraftKey,
  loadArticleDraft,
  persistArticleDraft,
} from "./useArticleDraft";

afterEach(() => vi.unstubAllGlobals());

it("keeps SEO skills and draft text while dropping legacy model metadata", () => {
  const values = new Map<string, string>();
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => values.set(key, value),
  });
  const draft = { title: "Sample", keyword: "", slug: "", content: "Text" };
  const generation = {
    skills: ["seo-content", "keyword-clustering"],
    review: { status: "revised" as const, changes: 2 },
  };
  persistArticleDraft("old", draft);
  values.set(
    "legacy",
    JSON.stringify({
      ...draft,
      generation: { ...generation, provider: "apinex", model: "old-model" },
    }),
  );
  const legacy = loadArticleDraft("legacy").draft;
  expect(legacy.content).toBe(draft.content);
  expect(legacy.generation).toEqual(generation);
  persistArticleDraft("legacy", legacy);
  expect(values.get("legacy")).not.toContain("old-model");
  persistArticleDraft("new", { ...draft, generation });
  expect(loadArticleDraft("new").draft.generation).toEqual(generation);
  expect(loadArticleDraft("old").draft.generation).toBeUndefined();
  expect(loadArticleDraft("old").draft.content).toBe(draft.content);
});

it("uses the researched keyword for a new draft without overwriting a saved draft", () => {
  vi.stubGlobal("localStorage", {
    getItem: (key: string) =>
      key === "saved"
        ? JSON.stringify({
            keyword: "saved",
            title: "old",
            slug: "",
            content: "text",
          })
        : null,
  });
  expect(
    loadArticleDraft("new", undefined, "عنوان جدید", true, "کلمه هدف").draft
      .keyword,
  ).toBe("کلمه هدف");
  expect(
    loadArticleDraft("saved", undefined, "عنوان جدید", true, "کلمه هدف").draft
      .keyword,
  ).toBe("saved");
});

it("defaults a recognized service page to service writing and keeps a saved choice", () => {
  vi.stubGlobal("localStorage", {
    getItem: (key: string) =>
      key === "saved"
        ? JSON.stringify({
            profile: "reference",
            keyword: "لوله‌کشی",
            title: "لوله‌کشی",
            slug: "plumbing",
            content: "متن ذخیره‌شده",
          })
        : null,
  });
  const servicePage = "https://example.com/services/plumbing/";
  expect(loadArticleDraft("new", servicePage).draft.profile).toBe("service");
  expect(loadArticleDraft("saved", servicePage).draft.profile).toBe(
    "reference",
  );
  expect(
    loadArticleDraft("new", "https://example.com/خدمات/تعمیر/").draft.profile,
  ).toBe("service");
});

it("loads an empty draft for another project without carrying content or images", () => {
  vi.stubGlobal("localStorage", {
    getItem: (key: string) =>
      key === "first"
        ? JSON.stringify({
            keyword: "a",
            title: "b",
            slug: "c",
            content: "private draft",
            image: null,
          })
        : null,
  });
  expect(loadArticleDraft("first").draft.content).toBe("private draft");
  expect(loadArticleDraft("second").draft).toMatchObject({
    keyword: "",
    title: "",
    content: "",
    image: null,
  });
});

it("survives denied storage and reports that the draft was not saved", () => {
  vi.stubGlobal("localStorage", {
    getItem: () => {
      throw new Error("Denied");
    },
    setItem: () => {
      throw new Error("Quota exceeded");
    },
  });
  const loaded = loadArticleDraft("first");
  expect(loaded.storageError).toBe(true);
  expect(loaded.draft.content).toBe("");
  expect(persistArticleDraft("first", loaded.draft)).toBe(false);
});

it("does not discard valid saved content because a target path contains a literal percent", () => {
  vi.stubGlobal("localStorage", {
    getItem: () =>
      JSON.stringify({
        keyword: "a",
        title: "b",
        slug: "old",
        content: "keep me",
      }),
  });
  const loaded = loadArticleDraft("first", "https://example.com/100%off");
  expect(loaded.draft.slug).toBe("100%off");
  expect(loaded.draft.content).toBe("keep me");
});

it("isolates blog drafts from other projects and the existing page editor", () => {
  expect(
    new Set([
      articleDraftKey("first", undefined, true),
      articleDraftKey("second", undefined, true),
      articleDraftKey("first"),
      articleDraftKey("first", "https://example.com/page"),
    ]).size,
  ).toBe(4);
  expect(articleDraftKey("first")).toBe("openseo-article-first");
  expect(articleDraftKey("first", undefined, true)).toBe("openseo-blog-first");
});

it("restores source language with its draft only", () => {
  const stored = new Map<string, string>();
  vi.stubGlobal("localStorage", {
    getItem: (k: string) => stored.get(k) ?? null,
    setItem: (k: string, value: string) => stored.set(k, value),
  });
  const key = articleDraftKey("a", undefined, true, "first");
  persistArticleDraft(key, {
    title: "بام سبز",
    keyword: "بام سبز",
    slug: "",
    content: "",
    referenceUrls: "https://one.org/a",
    referenceTranslation: "green roof",
  });
  expect(loadArticleDraft(key).draft.referenceTranslation).toBe("green roof");
  expect(
    loadArticleDraft(articleDraftKey("b", undefined, true, "first")).draft
      .referenceTranslation,
  ).toBe("");
});

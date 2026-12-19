import { it, expect, vi } from "vitest";
import { getPillarSuggestions, approvePillar } from "./keywordPillar";
const mock = vi.hoisted(() => ({
  auth: vi.fn(),
  read: vi.fn(),
  find: vi.fn(),
  write: vi.fn(),
}));
vi.mock("@tanstack/react-start", () => ({
  createServerFn: () => ({
    middleware: () => ({
      validator: (schema: { parse: (x: unknown) => unknown }) => ({
        handler:
          (handler: (x: unknown) => unknown) =>
          ({ data }: { data: unknown }) =>
            handler({
              data: schema.parse(data),
              context: {
                projectId: "mine",
                project: { domain: "example.test" },
              },
            }),
      }),
    }),
  }),
}));
vi.mock("./middleware", () => ({ requireProjectContext: [] }));
vi.mock("@/server/auth/org-gate", () => ({ requireOrgPermission: mock.auth }));

vi.mock("@/server/features/content/contentClusters", () => ({
  registerPillar: mock.write,
}));
vi.mock("@/server/features/content/keywordPillar", () => ({
  findPillars: mock.find,
}));
vi.mock("@/server/features/keywords/services/research/saved-keywords", () => ({
  getSavedKeywords: mock.read,
}));
const page = {
  url: "https://example.test/guide",
  title: "موضوع اصلی",
  bodyKind: "text" as const,
};
const member = { ...page, url: "https://example.test/sub", title: "زیرموضوع" };
const data = {
  projectId: "untrusted",
  keyword: "موضوع اصلی",
  aliases: [],
  page,
  members: [member],
  expected: null,
};
it("loads automatic topics for the authenticated project without writing any group", async () => {
  mock.read.mockResolvedValue({
    rows: [
      { projectId: "mine", keyword: "تراس سبز" },
      { projectId: "other", keyword: "لوله کشی" },
    ],
  });
  await getPillarSuggestions({ data: { projectId: "other", keyword: "" } });
  expect(mock.read).toHaveBeenCalledWith(
    expect.objectContaining({ projectId: "mine" }),
  );
  expect(mock.find).toHaveBeenCalledWith("mine", "example.test", "", [
    "تراس سبز",
  ]);
  expect(mock.write).not.toHaveBeenCalled();
});
it("checks permissions and commits only explicitly selected members", async () => {
  mock.auth.mockImplementationOnce(() => {
    throw new Error("forbidden");
  });
  await expect(approvePillar({ data })).rejects.toThrow("forbidden");
  expect(mock.write).not.toHaveBeenCalled();
  mock.write.mockResolvedValue("saved");
  await approvePillar({ data });
  expect(mock.auth).toHaveBeenCalledWith(expect.anything(), {
    integration: ["manage"],
  });
  expect(mock.write).toHaveBeenCalledExactlyOnceWith(
    "mine",
    data.keyword,
    page,
    [],
    { members: [member], expected: null },
  );
});
it("rejects foreign, system and image-only member pages before writing", async () => {
  for (const bad of [
    { ...member, url: "https://other.test/x" },
    { ...member, url: "https://example.test/checkout" },
    { ...member, bodyKind: "visual" as const },
  ]) {
    expect(await approvePillar({ data: { ...data, members: [bad] } })).toBe(
      "invalid",
    );
  }
  expect(mock.write).not.toHaveBeenCalled();
});

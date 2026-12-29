import { it, expect, vi, beforeEach } from "vitest";
import { advanceKeywordPlan, removeKeywordPlan } from "./keywordPlans";
const mock = vi.hoisted(() => ({
  auth: vi.fn(),
  pages: vi.fn(),
  read: vi.fn<(conditions: unknown) => unknown>(),
  write: vi.fn<(row: { content: string }) => unknown>(),
  commit: vi.fn<(conditions: unknown) => unknown>(),
  delete: vi.fn(),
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
vi.mock("@/lib/org-permissions", () => ({ hasOrgPermission: () => true }));
vi.mock("@/server/features/content/contentClusters", () => ({
  readDiscoveredPages: mock.pages,
  readContentClusters: async () => [],
}));
vi.mock("@/db/schema", () => ({
  projectContextSections: {
    content: "content",
    projectId: "projectId",
    key: "key",
  },
  savedKeywords: {},
}));
vi.mock("drizzle-orm", () => ({
  eq: (name: string, value: unknown) => [name, value],
  and: (...args: unknown[]) => args,
  desc: vi.fn(),
  like: vi.fn(),
  inArray: vi.fn(),
}));
vi.mock("@/db", () => ({
  db: {
    select: () => ({
      from: () => ({
        where: (conditions: unknown) => ({
          limit: () => mock.read(conditions),
          orderBy: () => mock.read(conditions),
        }),
      }),
    }),
    update: () => ({
      set: (doc: { content: string }) => {
        mock.write(doc);
        return {
          where: (conditions: unknown) => ({
            returning: () => mock.commit(conditions),
          }),
        };
      },
    }),
    delete: mock.delete,
  },
}));
const data = { projectId: "forged", id: "a", createdAt: "2026-01-01" };
const original = {
  ...data,
  languageCode: "fa",
  locationCode: 2364,
  goal: "growth",
  pages: [{ keyword: "تراس سبز", secondary: [], format: "guide" }],
};
const start = () =>
  advanceKeywordPlan({
    data: { ...data, revision: 0, action: { type: "start" } },
  });
beforeEach(() => {
  vi.resetAllMocks();
  mock.read.mockResolvedValue([{ content: JSON.stringify(original) }]);
  mock.commit.mockResolvedValue([{ key: "a" }]);
  mock.pages.mockResolvedValue([]);
});
it("requires explicit management permission before loading or updating the plan", async () => {
  mock.auth.mockImplementation(() => {
    throw new Error("forbidden");
  });
  await expect(start()).rejects.toThrow("forbidden");
  expect(mock.read).not.toHaveBeenCalled();
  expect(mock.write).not.toHaveBeenCalled();
});
it("binds updates to the authorized project and exact version; stale tabs cannot advance or remove an active queue", async () => {
  const started = await start();
  expect(started.status).toBe("ok");
  expect(mock.commit).toHaveBeenCalledWith([
    ["projectId", "mine"],
    ["key", "system:keyword-plan:a"],
    ["content", JSON.stringify(original)],
  ]);
  mock.read.mockResolvedValue([
    { content: mock.write.mock.calls[0][0].content },
  ]);
  await expect(start()).resolves.toEqual({ status: "stale" });
  await expect(removeKeywordPlan({ data })).resolves.toEqual({
    removed: false,
  });
  expect(mock.delete).not.toHaveBeenCalled();
  const prepared = await advanceKeywordPlan({
    data: { ...data, revision: 1, action: { type: "prepare" } },
  });
  expect(mock.pages).toHaveBeenCalledWith("mine");
  expect(prepared).toMatchObject({
    status: "ok",
    plan: { execution: { revision: 2, active: { title: "تراس سبز" } } },
  });
});
it("does not report success when a concurrent update wins", async () => {
  mock.commit.mockResolvedValue([]);
  await expect(start()).resolves.toEqual({ status: "stale" });
});

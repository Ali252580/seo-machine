import { createClient, type Client } from "@libsql/client";
import { drizzle } from "drizzle-orm/libsql";
import { afterAll, beforeAll, expect, it, vi } from "vitest";
import type * as ClusterStore from "./contentClusters";
vi.mock("cloudflare:workers", () => ({ env: { DATABASE_PROVIDER: "d1" } }));
let client: Client;
let store: typeof ClusterStore;
let writeContentClusters: typeof ClusterStore.writeContentClusters;
beforeAll(async () => {
  client = createClient({ url: "file::memory:" });
  vi.doMock("@/db", () => ({ db: drizzle(client) }));
  await client.execute(
    `CREATE TABLE project_context_sections (project_id TEXT NOT NULL, key TEXT NOT NULL, title TEXT, content TEXT NOT NULL, updated_at TEXT NOT NULL, updated_by TEXT NOT NULL, PRIMARY KEY(project_id, key))`,
  );
  store = await import("./contentClusters");
  ({ writeContentClusters } = store);
});
afterAll(() => client.close());
it("retains article identity and category membership after reopening", async () => {
  const page = {
    url: "https://example.com/article",
    title: "نگهداری روف گاردن",
    kind: "article" as const,
    categoryUrls: ["https://example.com/category/roof"],
  };
  await store.rememberDiscoveredPages("metadata", [page]);
  expect(await store.readDiscoveredPages("metadata")).toEqual([page]);
  const evidence = await store.readDiscoveredEvidence("metadata");
  expect(Number.isFinite(Date.parse(evidence[0].observedAt))).toBe(true);
  expect(evidence[0].url).toBe(page.url);
  await store.rememberDiscoveredPages("metadata", [
    { url: page.url, title: "عنوان تازه" },
  ]);
  expect(await store.readDiscoveredPages("metadata")).toEqual([
    { ...page, title: "عنوان تازه" },
  ]);
});
it("remembers discovered pages across sources without leaking between projects", async () => {
  await store.rememberDiscoveredPages("links-a", [
    { url: "https://example.com/a", title: "A" },
  ]);
  await store.rememberDiscoveredPages("links-a", [
    { url: "https://example.com/b", title: "B" },
    { url: "https://example.com/a", title: "Updated" },
  ]);
  expect(await store.readDiscoveredPages("links-a")).toHaveLength(2);
  expect(await store.readDiscoveredPages("links-a")).toContainEqual({
    url: "https://example.com/a",
    title: "Updated",
  });
  expect(await store.readDiscoveredPages("links-b")).toEqual([]);
});
it("persists maps independently per project and supports replacing and clearing a map", async () => {
  const clusters = [
    {
      pillar: { url: "https://example.com/hub", title: "مرجع" },
      pages: [{ url: "https://example.com/spoke", title: "زیرموضوع" }],
    },
  ];
  expect(await store.readContentClusters("a")).toEqual([]);
  await writeContentClusters("a", clusters);
  expect(await store.readContentClusters("a")).toEqual(clusters);
  expect(await store.readContentClusters("b")).toEqual([]);
  await writeContentClusters("a", []);
  expect(await store.readContentClusters("a")).toEqual([]);
});

it("removes just the confirmed group even with an unrelated legacy duplicate and persists an empty map", async () => {
  const terrace = {
    pillar: {
      url: "https://site.test/تراس-سبز/",
      title: "تراس سبز",
      pillarTopics: ["تراس سبز"],
    },
    pages: [],
  };
  const other = {
    pillar: { url: "https://site.test/hub", title: "گروه دیگر" },
    pages: [{ url: "https://www.site.test/hub/", title: "قدیمی" }],
  };
  await writeContentClusters("tenant-1", [terrace, other]);
  await writeContentClusters("tenant-2", [terrace]);
  expect((await store.removeCluster("tenant-1", terrace)).status).toBe("saved");
  expect(await store.readContentClusters("tenant-1")).toEqual([other]);
  expect(await store.readContentClusters("tenant-2")).toEqual([terrace]);
  expect((await store.removeCluster("tenant-1", other)).status).toBe("saved");
  expect(await store.readContentClusters("tenant-1")).toEqual([]);
  expect((await store.saveMap("tenant-1", [], [terrace])).status).toBe("saved");
  expect(await store.readContentClusters("tenant-1")).toEqual([terrace]);
});
it("does not delete a group edited elsewhere or revive a deleted group from an old tab", async () => {
  const group = {
    pillar: { url: "https://site.test/p", title: "موضوع" },
    pages: [],
  };
  const edited = {
    pillar: { ...group.pillar, title: "تغییر کرده" },
    pages: [],
  };
  await writeContentClusters("race", [edited]);
  expect((await store.removeCluster("race", group)).status).toBe("conflict");
  expect(await store.readContentClusters("race")).toEqual([edited]);
  await store.removeCluster("race", edited);
  expect((await store.saveMap("race", [edited], [group])).status).toBe(
    "conflict",
  );
  expect(await store.readContentClusters("race")).toEqual([]);
});
it("saves selected pages together after approval and safely extends a previously registered hub", async () => {
  const hub = {
    url: "https://example.com/hub",
    title: "راهنمای خرید",
    bodyKind: "text" as const,
  };
  const member = {
    url: "https://example.com/a",
    title: "راهنمای خرید محصول",
    bodyKind: "text" as const,
  };
  const extra = { ...member, url: "https://example.com/b" };
  const id = "approve-group";
  const first = { expected: null, members: [member] };
  expect(await store.registerPillar(id, hub.title, hub, [], first)).toBe(
    "saved",
  );
  const [group] = await store.readContentClusters(id);
  expect(group.pages).toEqual([member]);
  expect(
    await store.registerPillar(id, hub.title, hub, [], {
      expected: group,
      members: [extra],
    }),
  ).toBe("saved");
  expect(
    await store.registerPillar(id, hub.title, hub, [], {
      expected: group,
      members: [],
    }),
  ).toBe("conflict");
  const [updated] = await store.readContentClusters(id);
  expect(updated.pages).toEqual([member, extra]);
  expect(
    await store.registerPillar(id, hub.title, hub, [], {
      expected: updated,
      members: [{ ...member, url: member.url + "/" }],
    }),
  ).toBe("conflict");
  expect(await store.readContentClusters("another-project")).toEqual([]);
});

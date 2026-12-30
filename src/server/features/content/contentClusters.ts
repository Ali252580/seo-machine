import { and, eq, like } from "drizzle-orm";
import { db } from "@/db";
import { projectContextSections } from "@/db/schema";
import {
  contentClustersSchema,
  type ContentCluster,
  type DiscoveredClusterPage,
  discoveredClusterPageSchema,
  mergeDiscoveredPages,
} from "@/shared/contentClusters";
import { assignPillar } from "@/shared/keywordPillar";
const KEY = "system:content-clusters";
const PAGE_KEY = "system:discovered-page:";

export async function rememberDiscoveredPages(
  projectId: string,
  pages: DiscoveredClusterPage[],
) {
  const known = new Map(
    (await readDiscoveredPages(projectId)).map((page) => [page.url, page]),
  );
  const valid = [
    ...new Map(
      pages.flatMap((page) => {
        const parsed = discoveredClusterPageSchema.safeParse(page);
        return parsed.success ? [[page.url, parsed.data] as const] : [];
      }),
    ).values(),
  ];
  // Store independently so concurrent discovery requests cannot overwrite another source's pages.
  for (const page of valid) {
    const digest = await crypto.subtle.digest(
      "SHA-256",
      new TextEncoder().encode(page.url),
    );
    const key =
      PAGE_KEY +
      [...new Uint8Array(digest)]
        .map((byte) => byte.toString(16).padStart(2, "0"))
        .join("");
    const values = {
      content: JSON.stringify(
        mergeDiscoveredPages([
          ...(known.has(page.url) ? [known.get(page.url)!] : []),
          page,
        ])[0],
      ),
      updatedAt: new Date().toISOString(),
      updatedBy: "sam" as const,
    };
    await db
      .insert(projectContextSections)
      .values({ projectId, key, ...values })
      .onConflictDoUpdate({
        target: [projectContextSections.projectId, projectContextSections.key],
        set: values,
      });
  }
}

export async function readDiscoveredPages(projectId: string) {
  const entries = await readDiscoveredEvidence(projectId);
  return entries.map(({ observedAt: _observedAt, ...page }) => page);
}
export async function readDiscoveredEvidence(projectId: string) {
  const rows = await db
    .select({
      content: projectContextSections.content,
      observedAt: projectContextSections.updatedAt,
    })
    .from(projectContextSections)
    .where(
      and(
        eq(projectContextSections.projectId, projectId),
        like(projectContextSections.key, `${PAGE_KEY}%`),
      ),
    );
  return rows.flatMap((row) => {
    try {
      const page = discoveredClusterPageSchema.safeParse(
        JSON.parse(row.content),
      );
      return page.success ? [{ ...page.data, observedAt: row.observedAt }] : [];
    } catch {
      return [];
    }
  });
}
export async function readContentClusters(projectId: string) {
  const [row] = await db
    .select({ content: projectContextSections.content })
    .from(projectContextSections)
    .where(
      and(
        eq(projectContextSections.projectId, projectId),
        eq(projectContextSections.key, KEY),
      ),
    )
    .limit(1);
  if (!row) return [];
  return contentClustersSchema.parse(JSON.parse(row.content));
}
export async function writeContentClusters(
  projectId: string,
  clusters: ContentCluster[],
) {
  const values = {
    content: JSON.stringify(clusters),
    updatedAt: new Date().toISOString(),
    updatedBy: "user" as const,
  };
  await db
    .insert(projectContextSections)
    .values({ projectId, key: KEY, ...values })
    .onConflictDoUpdate({
      target: [projectContextSections.projectId, projectContextSections.key],
      set: values,
    });
}

// Compare the original JSON to keep a concurrent cluster edit from being lost.
export async function registerPillar(
  projectId: string,
  keyword: string,
  page: ContentCluster["pillar"],
  aliases: string[],
  approval: {
    members: ContentCluster["pages"];
    expected: ContentCluster | null;
  },
) {
  return (
    await updateMap(projectId, (clusters) =>
      assignPillar(clusters, keyword, page, aliases, approval),
    )
  ).status;
}

export function removeCluster(projectId: string, expected: ContentCluster) {
  return updateMap(projectId, (clusters) => {
    const index = clusters.findIndex(
      (c) => JSON.stringify(c) === JSON.stringify(expected),
    );
    if (index < 0) return null;
    return clusters.filter((_, i) => i !== index);
  });
}

export function saveMap(
  projectId: string,
  expected: ContentCluster[],
  next: ContentCluster[],
  updatedBy: "user" | "sam" = "user",
) {
  return updateMap(
    projectId,
    (clusters) =>
      JSON.stringify(clusters) === JSON.stringify(expected) ? next : null,
    updatedBy,
  );
}

async function updateMap(
  projectId: string,
  change: (groups: ContentCluster[]) => ContentCluster[] | null,
  updatedBy: "user" | "sam" = "user",
) {
  const table = projectContextSections;
  const where = and(eq(table.projectId, projectId), eq(table.key, KEY));
  const [row] = await db
    .select({ content: table.content })
    .from(table)
    .where(where)
    .limit(1);
  const clusters = row
    ? contentClustersSchema.parse(JSON.parse(row.content))
    : [];
  const next = change(clusters);
  if (!next) return { status: "conflict", clusters } as const;
  const values = {
    content: JSON.stringify(contentClustersSchema.parse(next)),
    updatedBy,
    updatedAt: new Date().toISOString(),
  };
  const saved = row
    ? await db
        .update(table)
        .set(values)
        .where(and(where, eq(table.content, row.content)))
        .returning({ key: table.key })
    : await db
        .insert(table)
        .values({ projectId, key: KEY, ...values })
        .onConflictDoNothing()
        .returning({ key: table.key });
  return saved.length
    ? ({ status: "saved", clusters: next } as const)
    : ({
        status: "stale",
        clusters: await readContentClusters(projectId),
      } as const);
}

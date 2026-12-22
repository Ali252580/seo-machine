import { and, eq, lt } from "drizzle-orm";
import { db } from "@/db";
import { projectContextSections as table } from "@/db/schema";
import { AppError } from "@/server/lib/errors";
import type { BillingCustomerContext } from "@/server/billing/subscription";
import { getSavedKeywords } from "@/server/features/keywords/services/research/saved-keywords";
import { ProjectContextRepository } from "@/server/features/project-context/repositories/ProjectContextRepository";
import { clusterSearchTopic, sameSitePage } from "@/shared/contentClusters";
import { projectSiteIndex } from "./projectSiteIndex";
import { readContentClusters, readDiscoveredPages } from "./contentClusters";
import { editorialTerms } from "./editorialTerms";
import { embedProject } from "./embedProject";
import {
  batch,
  embeddingModel,
  indexSchema,
  inventory,
  matches,
  synonymsFor,
  type Index,
} from "./semanticIndex";

const key = "system:semantic-index-v1";
const scope = (id: string, k = key) =>
  and(eq(table.projectId, id), eq(table.key, k));
export async function readBrain(id: string, domain?: string | null) {
  if (!domain) return;
  const [row] = await db
    .select({ content: table.content })
    .from(table)
    .where(scope(id))
    .limit(1);
  if (!row) return;
  const parsed = indexSchema.safeParse(JSON.parse(row.content));
  if (!parsed.success) throw new AppError("EMBEDDING_FAILED");
  const index = parsed.data;
  if (
    index.projectId !== id ||
    index.domain !== domain ||
    index.docs.some((d) => d.url && !sameSitePage(d.url, domain))
  )
    return;
  return index;
}
export function brainEvidence(index: Index | undefined, keyword: string) {
  const aliases = index ? synonymsFor(index.rules, keyword) : [];
  const related = matches(
    index,
    keyword,
    index ? editorialTerms(index.domain, keyword) : [],
  );
  const pages = related
    .flatMap((r) =>
      r.url
        ? [{ url: r.url, title: r.title, kind: r.kind, semantic: r.semantic }]
        : [],
    )
    .slice(0, 6);
  const terms = related
    .filter((r) => !r.url)
    .map((r) => r.title)
    .slice(0, 8);
  return { aliases, pages, terms };
}
export function overview(index?: Index) {
  const docs = index?.docs ?? [];
  return {
    updated: index?.updated ?? "",
    rules: index?.rules ?? "",
    model: embeddingModel,
    pages: docs.filter((d) => d.url).length,
    keywords: docs.filter((d) => !d.url).length,
    indexed: docs.filter((d) => d.vector).length,
    total: docs.length,
    credits: index?.credits ?? 0,
    tokens: index?.tokens ?? 0,
    costUsd: index?.costUsd ?? 0,
    runs: index?.runs ?? 0,
    examples: docs
      .filter((d) => d.eligible && d.vector)
      .slice(0, 5)
      .map((d) => d.title),
  };
}
async function collect(id: string, domain: string, old?: Index) {
  const [groups, stored, keys, saved, site] = await Promise.all([
    readContentClusters(id),
    readDiscoveredPages(id),
    ProjectContextRepository.listKeyPages(id),
    getSavedKeywords({
      projectId: id,
      page: 1,
      pageSize: 250,
      sort: "createdAt",
      order: "desc",
    }),
    projectSiteIndex(id, domain, 1000).catch(() => null),
  ]);
  const sitePages = (site?.urls ?? []).map((url) => ({
    url,
    title: site?.anchors?.[url] || clusterSearchTopic(url),
  }));
  if (!sitePages.length && old?.docs.length)
    throw new AppError("EMBEDDING_FAILED");
  const pages = [
    ...groups.flatMap((g) => [g.pillar, ...g.pages]),
    ...stored,
    ...keys.map((k) => ({
      url: k.url,
      title: k.topic || clusterSearchTopic(k.url),
    })),
    ...sitePages,
  ];
  const keywords = [
    ...groups.flatMap((g) => g.pillar.pillarTopics ?? []),
    ...saved.rows.filter((k) => k.projectId === id).map((k) => k.keyword),
  ];
  return inventory(domain, pages, keywords);
}
async function lock(id: string) {
  const now = new Date().toISOString();
  const k = key + ":lock";
  const claim = await db
    .insert(table)
    .values({
      projectId: id,
      key: k,
      content: "",
      updatedAt: now,
      updatedBy: "sam",
    })
    .onConflictDoUpdate({
      target: [table.projectId, table.key],
      set: { updatedAt: now },
      setWhere: lt(
        table.updatedAt,
        new Date(Date.now() - 180000).toISOString(),
      ),
    })
    .returning({ id: table.projectId });
  if (!claim.length) throw new AppError("CONFLICT");
  return { guard: and(scope(id, k), eq(table.updatedAt, now)) };
}
export async function updateBrain(
  customer: BillingCustomerContext & { projectId: string },
  domain: string,
  rules: string,
  version: string,
  mode: "index" | "rules" | "clear",
) {
  const id = customer.projectId;
  const { guard } = await lock(id);
  try {
    const old = await readBrain(id, domain);
    if ((old?.updated ?? "") !== version) throw new AppError("CONFLICT");
    if (mode === "clear") {
      await db.delete(table).where(scope(id));
      return overview();
    }
    const docs =
      mode === "index" ? await collect(id, domain, old) : (old?.docs ?? []);
    if (mode === "index" && !docs.length)
      throw new AppError("EMBEDDING_FAILED");
    const { inputs, vectors } = batch(docs, old);
    const usage =
      mode === "index" && inputs.length
        ? await embedProject(inputs, customer)
        : null;
    if (usage)
      for (const d of docs)
        d.vector = usage.vectors.get(d.text) ?? vectors.get(d.text);
    else for (const d of docs) d.vector = vectors.get(d.text);
    const updated = new Date().toISOString();
    const index: Index = {
      projectId: id,
      domain,
      model: embeddingModel,
      updated,
      rules,
      docs,
      tokens: (old?.tokens ?? 0) + (usage?.tokens ?? 0),
      credits: (old?.credits ?? 0) + (usage?.credits ?? 0),
      costUsd: (old?.costUsd ?? 0) + (usage?.costUsd ?? 0),
      runs: (old?.runs ?? 0) + (usage ? 1 : 0),
    };
    const values = {
      updatedBy: "user" as const,
      content: JSON.stringify(indexSchema.parse(index)),
      updatedAt: updated,
    };
    await db
      .insert(table)
      .values({ projectId: id, key, ...values })
      .onConflictDoUpdate({
        target: [table.projectId, table.key],
        set: values,
      });
    return overview(index);
  } finally {
    await db.delete(table).where(guard);
  }
}

import { isErrorCode } from "@/shared/error-codes";
import { INITIAL_BRAIN_BATCHES } from "@/shared/brainSetup";
import { ProjectRepository } from "@/server/features/projects/repositories/ProjectRepository";
import { and, eq, lt, or, like } from "drizzle-orm";
import { db } from "@/db";
import { projectContextSections as table } from "@/db/schema";
import { AppError } from "@/server/lib/errors";
import type { BillingCustomerContext } from "@/server/billing/subscription";
import { getSavedKeywords } from "@/server/features/keywords/services/research/saved-keywords";
import { ProjectContextRepository } from "@/server/features/project-context/repositories/ProjectContextRepository";
import {
  clusterSearchTopic,
  sameSitePage,
  isEditorialPage,
  type DiscoveredClusterPage,
} from "@/shared/contentClusters";
import { projectSiteIndex } from "./projectSiteIndex";
import { readContentClusters, readDiscoveredPages } from "./contentClusters";

import { embedProject } from "./embedProject";
import {
  batch,
  embeddingModel,
  indexSchema,
  inventory,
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
export { brainEvidence } from "./brainContext";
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
  const priority: DiscoveredClusterPage[] = [
    ...groups.map((g) => g.pillar),
    ...keys.map((k) => ({
      url: k.url,
      title: k.topic || clusterSearchTopic(k.url),
    })),
    ...groups.flatMap((g) => g.pages),
  ];
  const targets = priority
    .filter(
      (p) =>
        sameSitePage(p.url, domain) &&
        isEditorialPage(p.url) &&
        !new URL(p.url).search,
    )
    .slice(0, 6);
  const heads = targets.length
    ? await import("./keywordPillar")
        .then((m) => m.inspectClusterBatch(targets))
        .catch(() => [])
    : [];
  const pages = [
    ...heads.filter((p) => p.bodyKind),
    ...priority,
    ...stored,
    ...sitePages,
  ];
  const keywords = [
    ...groups.flatMap((g) => g.pillar.pillarTopics ?? []),
    ...saved.rows.filter((k) => k.projectId === id).map((k) => k.keyword),
  ];
  return inventory(domain, pages, keywords);
}
type Customer = BillingCustomerContext & { projectId: string };
const lockKey = key + ":lock";
const leaseMs = 180000;
export async function lock(id: string, content = "", resource = lockKey) {
  const now = new Date().toISOString();
  const claim = await db
    .insert(table)
    .values({
      projectId: id,
      key: resource,
      content,
      updatedAt: now,
      updatedBy: "sam",
    })
    .onConflictDoUpdate({
      target: [table.projectId, table.key],
      set: { updatedAt: now, content },
      setWhere: or(
        like(table.content, "failed|%"),
        lt(table.updatedAt, new Date(Date.now() - leaseMs).toISOString()),
      ),
    })
    .returning({ id: table.projectId });
  if (!claim.length) throw new AppError("CONFLICT");
  return and(
    scope(id, resource),
    eq(table.updatedAt, now),
    eq(table.content, content),
  );
}

export async function brainSetupStatus(id: string, domain?: string | null) {
  if (!domain) return null;
  const [row] = await db
    .select({ content: table.content, updatedAt: table.updatedAt })
    .from(table)
    .where(scope(id, lockKey))
    .limit(1);
  if (!row) return null;
  if (row.content === domain)
    return Date.now() - Date.parse(row.updatedAt) < leaseMs
      ? "running"
      : "EMBEDDING_FAILED";
  const [state, host, code] = row.content.split("|");
  return state === "failed" && host === domain && isErrorCode(code)
    ? code
    : null;
}

async function saveBatch({
  customer,
  domain,
  rules,
  docs,
  old,
  mode,
}: {
  customer: Customer;
  domain: string;
  rules: string;
  docs: Index["docs"];
  old: Index | undefined;
  mode: "index" | "rules" | "initial";
}) {
  const { inputs, vectors } = batch(docs, old);
  const usage =
    mode !== "rules" && inputs.length
      ? await embedProject(inputs, customer)
      : null;
  for (const d of docs)
    d.vector = usage?.vectors.get(d.text) ?? vectors.get(d.text);
  const updated = new Date().toISOString();
  const prior = new Map(
    old?.docs
      .filter((d) => d.vector)
      .map((d) => [d.text, d.indexedAt ?? old.updated]),
  );
  for (const d of docs)
    if (d.vector) d.indexedAt = prior.get(d.text) ?? updated;
  const index: Index = {
    projectId: customer.projectId,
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
    updatedBy: mode === "initial" ? ("sam" as const) : ("user" as const),
    content: JSON.stringify(indexSchema.parse(index)),
    updatedAt: updated,
  };
  await db
    .insert(table)
    .values({ projectId: customer.projectId, key, ...values })
    .onConflictDoUpdate({
      target: [table.projectId, table.key],
      set: values,
    });
  return index;
}

// Acquire the lock before responding so even a fast visit sees the loader.
// A failed marker is immediately reclaimable. Never store provider messages.
export async function initializeBrain(
  customer: Customer,
  domain: string,
  defer: (job: Promise<void>) => void,
) {
  const id = customer.projectId;
  const started = Date.now();
  const guard = await lock(id, domain);
  defer(
    import("./siteIntake")
      .then((m) => m.analyzeSite(customer, domain, false))
      .catch(() => console.warn("[site-profile] automatic review unavailable")),
  );
  async function run() {
    try {
      if (!(await readBrain(id, domain))) {
        const docs = await collect(id, domain);
        if (!docs.length) throw new AppError("EMBEDDING_FAILED");
        let index: Index | undefined;
        for (let i = 0; i < INITIAL_BRAIN_BATCHES; i++) {
          if (Date.now() - started > 110000)
            throw new AppError("EMBEDDING_FAILED");
          const project = await ProjectRepository.getProjectForOrganization(
            id,
            customer.organizationId,
          );
          if (project?.domain !== domain) break;
          index = await saveBatch({
            customer,
            domain,
            rules: "",
            docs,
            old: index,
            mode: "initial",
          });
          if (index.docs.every((d) => d.vector)) break;
        }
      }
      await db.delete(table).where(guard);
    } catch (error) {
      const code =
        error instanceof AppError &&
        [
          "INSUFFICIENT_CREDITS",
          "OPENAI_SEARCH_CONFIG",
          "OPENAI_SEARCH_QUOTA",
        ].includes(error.code)
          ? error.code
          : "EMBEDDING_FAILED";
      await db
        .update(table)
        .set({ content: ["failed", domain, code].join("|") })
        .where(guard);
    }
  }
  defer(
    run().catch(() =>
      console.warn("[project-brain] initialization interrupted", id),
    ),
  );
}

export async function updateBrain(
  customer: Customer,
  domain: string,
  rules: string,
  version: string,
  mode: "index" | "rules" | "clear",
) {
  const id = customer.projectId;
  const guard = await lock(id);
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
    return overview(
      await saveBatch({ customer, domain, rules, docs, old, mode }),
    );
  } finally {
    await db.delete(table).where(guard);
  }
}

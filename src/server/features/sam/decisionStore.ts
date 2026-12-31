import { z } from "zod";
import { and, eq, inArray, like, desc } from "drizzle-orm";
import { db } from "@/db";
import { projectContextSections as records } from "@/db/schema";
import { AppError } from "@/server/lib/errors";
import { sameSitePage } from "@/shared/contentClusters";
import { digest } from "./auditValidity";
import type { PeriodicRecommendations } from "./recommendationSnapshot";
import { readProjectChanges } from "./searchScope";
import { diagnose } from "@/shared/searchDecision";
import { policyFor } from "./automationJournal";
import { setResponseStatus } from "@tanstack/react-start/server";
export const decisionKey = (id: string) => "system:automation-decision:" + id;
const key = decisionKey;
const status = z.enum([
  "pending",
  "approved",
  "rejected",
  "assigned",
  "verifying",
  "cancelled",
  "verified",
  "regression",
  "no_change",
]);
export const decisionEntry = z.object({
  id: z.string(),
  page: z.string(),
  title: z.string(),
  brief: z.string(),
  revision: z.number(),
  state: status,
  actor: z.string(),
  at: z.string(),
  log: z.array(z.object({ state: status, actor: z.string(), at: z.string() })),
  baseline: z.string(),
  kpi: z.string(),
  earliest: z.string().optional(),
  rule: z.string().optional(),
  observation: z.string().optional(),
  speed: z
    .object({
      scope: z.string(),
      page: z.string(),
      device: z.enum(["mobile", "desktop"]),
      finding: z.string(),
      proof: z.array(z.string()),
      group: z.string().optional(),
    })
    .optional(),
});
const entry = decisionEntry;
import type { decisionInput } from "@/shared/decisionInput";
type Input = z.infer<typeof decisionInput>;
function conflict(): never {
  setResponseStatus(409);
  throw new AppError("CONFLICT");
}
type Item = PeriodicRecommendations["items"][number];
function fingerprint(projectId: string, item: Item, at: string | null) {
  return digest([
    projectId,
    item.id,
    item.page,
    item.origin?.evidenceRevision,
    item.evidence,
    item.plan,
    at,
  ]);
}
export async function decorate(
  projectId: string,
  source: PeriodicRecommendations,
): Promise<PeriodicRecommendations> {
  const ids = source.items.map((i) =>
    fingerprint(projectId, i, source.updatedAt),
  );
  if (!ids.length) return source;
  const rows = await db
    .select({ content: records.content })
    .from(records)
    .where(
      and(eq(records.projectId, projectId), inArray(records.key, ids.map(key))),
    );
  const decisions = rows.map((r) => entry.parse(JSON.parse(r.content)));
  return {
    ...source,
    items: source.items.map((item, index) => {
      const snapshot = ids[index],
        record = decisions.find((d) => d.id === snapshot);
      return {
        ...item,
        snapshot,
        decision: record?.state,
        revision: record?.revision ?? 0,
      };
    }),
  };
}
export async function readDecision(projectId: string, id: string) {
  const [row] = await db
    .select({ content: records.content })
    .from(records)
    .where(and(eq(records.projectId, projectId), eq(records.key, key(id))));
  return row ? entry.parse(JSON.parse(row.content)) : null;
}
export async function listDecisions(projectId: string) {
  const rows = await db
    .select({ content: records.content })
    .from(records)
    .where(and(eq(records.projectId, projectId), like(records.key, key("%"))))
    .orderBy(desc(records.updatedAt))
    .limit(60);
  return rows
    .map((r) => entry.parse(JSON.parse(r.content)))
    .filter((d) => !d.speed);
}
async function resolve(input: Input) {
  const { projectId, id, snapshot } = input;
  if (input.source === "proposal") {
    const { getPeriodicRecommendations } =
      await import("./periodicRecommendations");
    const source = await getPeriodicRecommendations(projectId);
    const item = source.items.find((i) => i.id === id);
    if (
      !item?.page ||
      source.status !== "ready" ||
      snapshot !== fingerprint(projectId, item, source.updatedAt) ||
      (item.validity && item.validity !== "valid") ||
      !source.updatedAt ||
      Date.now() - Date.parse(source.updatedAt) > 30 * 86400000
    )
      conflict();
    return {
      ref: snapshot,
      page: item.page,
      title: item.pageTitle ?? "",
      brief: [item.title, item.action, item.evidence].join(" · ").slice(0, 400),
      baseline: snapshot,
      kpi: item.auditId ? "technical" : "ctr",
      technical: !!item.auditId,
      rule: item.origin?.auditType,
    };
  }
  const data = await readProjectChanges(projectId);
  if (!data.connected || data.scope.snapshotId !== snapshot) conflict();
  const row = data.groups.losses.find((r) => digest([snapshot, r.key]) === id);
  if (!row?.current || !row.previous) conflict();
  const diagnosis = diagnose(
    row.previous,
    row.current,
    await policyFor(projectId),
  );
  if (diagnosis.state === "low_sample") conflict();
  return {
    ref: id,
    page: row.key,
    title: "",
    brief: [
      data.periods.current.startDate,
      data.periods.current.endDate,
      "ایران · صفحات وب · تغییر کلیک",
      row.previous.clicks,
      "به",
      row.current.clicks,
      diagnosis.instruction,
    ]
      .join(" ")
      .slice(0, 400),
    baseline: snapshot,
    kpi: "clicks",
    technical: false,
    rule: undefined,
  };
}
function ensureRevision(d: z.infer<typeof entry> | null, r: number) {
  if ((d?.revision ?? 0) !== r) conflict();
}
function ensureGeneric(d: z.infer<typeof entry> | null) {
  if (d?.speed) conflict();
}
export async function commitDecision(
  input: Input,
  domain: string | null,
  actor: string,
) {
  const { projectId, revision, action } = input;
  const previous = ["recheck", "cancel", "done"].includes(action)
    ? await readDecision(
        projectId,
        input.source === "gsc" ? input.id : input.snapshot,
      )
    : null;
  ensureGeneric(previous);
  const selected = previous
    ? { ...previous, ref: previous.id, technical: previous.kpi === "technical" }
    : await resolve(input);
  const { ref: id, page, title, brief, baseline, kpi, technical } = selected;
  if (
    !domain ||
    !sameSitePage(page, domain) ||
    (technical && action === "approve")
  )
    conflict();
  const old = previous ?? (await readDecision(projectId, id));
  ensureGeneric(old);
  ensureRevision(old, revision);
  if (
    action === "done" &&
    old?.state !== "assigned" &&
    old?.state !== "approved"
  )
    conflict();
  if (
    action === "recheck" &&
    (old?.state !== "verifying" ||
      !old.earliest ||
      Date.parse(old.earliest) > Date.now())
  )
    conflict();
  const at = new Date().toISOString();
  let state: z.infer<typeof status> =
    action === "assign"
      ? "assigned"
      : action === "approve"
        ? "approved"
        : action === "reject"
          ? "rejected"
          : action === "cancel"
            ? "cancelled"
            : "verifying";
  const result =
    action === "recheck" && old
      ? await verifyDecision(old, domain, projectId)
      : null;
  if (result) state = result.state;
  const event = { state, actor, at };
  const next = entry.parse({
    id,
    page,
    title,
    brief,
    baseline,
    kpi,
    rule: selected.rule,
    observation: result?.note,
    revision: revision + 1,
    ...event,
    at: action === "recheck" ? old?.at : at,
    earliest:
      action === "done"
        ? new Date(Date.now() + (technical ? 0 : 32) * 86400000).toISOString()
        : old?.earliest,
    log: [...(old?.log ?? []), event],
  });
  const payload = {
    projectId,
    key: key(id),
    content: JSON.stringify(next),
    updatedAt: at,
    updatedBy: "user" as const,
  };
  const stored = old
    ? await db
        .update(records)
        .set(payload)
        .where(
          and(
            eq(records.projectId, projectId),
            eq(records.key, key(id)),
            eq(records.content, JSON.stringify(old)),
          ),
        )
        .returning({ key: records.key })
    : await db
        .insert(records)
        .values(payload)
        .onConflictDoNothing()
        .returning({ key: records.key });
  if (!stored.length) conflict();
  return { id, state };
}

async function verifyDecision(
  old: z.infer<typeof entry>,
  domain: string,
  projectId: string,
): Promise<{ state: z.infer<typeof status>; note: string }> {
  if (old.kpi === "technical") {
    const { checkPage } = await import("./technicalRecheck");
    const obs = await checkPage(old.page, old.rule ?? "", domain);
    return {
      state:
        obs.hit === null ? "verifying" : obs.hit ? "no_change" : "verified",
      note:
        obs.at +
        " · " +
        (obs.hit === null
          ? "امکان تشخیص با یک صفحه نیست. ممیزی لازم است."
          : obs.hit
            ? "ایراد همچنان دیده شد."
            : "این نشانه در HTML نمونه دیده نشد. وضعیت ایندکس جداگانه بررسی شود."),
    };
  }
  const { measureDecision } = await import("./measureDecision");
  const state = await measureDecision(projectId, old.page, old.at, old.kpi);
  return {
    state,
    note:
      state === "verifying"
        ? "دادهٔ نهایی یا نمونهٔ کافی در دسترس نیست."
        : "دو دورهٔ ۲۸ روزه · تغییر تقاضا و فصل می‌توانند روی نتیجه اثر بگذارند.",
  };
}

import { eq, and, desc } from "drizzle-orm";
import { db } from "@/db";
import { visibilityRecords as logs, projectCompetitors } from "@/db/schema";
import { auditedChange } from "@/server/billing/admin-actions";
import { AppError } from "@/server/lib/errors";
import { profileSchema, type Profile } from "@/shared/visibility/profile";
import { publicUrl, type Scope } from "./scope";
export const within = (c: Scope) =>
  and(
    eq(logs.projectId, c.projectId),
    eq(logs.organizationId, c.organizationId),
    eq(logs.host, c.host),
  );
export async function append(
  c: Scope,
  kind: string,
  key: string,
  payload: unknown,
  version: number,
) {
  if (!c.manage) throw new AppError("FORBIDDEN");
  const id = crypto.randomUUID(),
    createdAt = new Date().toISOString();
  try {
    await auditedChange(
      {
        actor: c.userId,
        target: c.projectId,
        action: "visibility:" + kind,
        previous: "none",
        result: id,
        reason: "AI Visibility " + kind,
        details: JSON.stringify({ org: c.organizationId, version }),
      },
      (tx) =>
        tx.insert(logs).values({
          id,
          organizationId: c.organizationId,
          projectId: c.projectId,
          host: c.host,
          kind,
          key,
          version,
          payload: JSON.stringify(payload),
          actor: c.userId,
          createdAt,
        }),
    );
  } catch (error) {
    const [duplicate] = await db
      .select({ id: logs.id })
      .from(logs)
      .where(and(within(c), eq(logs.key, key)));
    if (duplicate) throw new AppError("CONFLICT");
    throw error;
  }
  return { id, createdAt };
}
export async function current(c: Scope) {
  const [row] = await db
    .select()
    .from(logs)
    .where(and(within(c), eq(logs.kind, "profile")))
    .orderBy(desc(logs.version))
    .limit(1);
  return row
    ? {
        id: row.id,
        version: row.version,
        at: row.createdAt,
        profile: profileSchema.parse(JSON.parse(row.payload)),
      }
    : null;
}
export async function suggestions(c: Scope) {
  return db
    .select({
      name: projectCompetitors.name,
      domain: projectCompetitors.domain,
    })
    .from(projectCompetitors)
    .where(eq(projectCompetitors.projectId, c.projectId))
    .limit(15);
}
export async function save(c: Scope, profile: Profile, expected: number) {
  const p = profileSchema.parse(profile);
  if (
    [p.about, p.contact, ...p.pages.map((page) => page.url)].some(
      (url) => url && !publicUrl(url, c.host),
    ) ||
    p.social.some((url) => !publicUrl(url)) ||
    p.competitors.some(
      (r) =>
        !publicUrl("https://" + r.domain) ||
        r.domain === c.host ||
        r.domain.includes("/"),
    )
  )
    throw new AppError("VALIDATION_ERROR");
  if (p.about) p.about = new URL(p.about).href;
  if (p.contact) p.contact = new URL(p.contact).href;
  for (const page of p.pages) page.url = new URL(page.url).href;
  if (((await current(c))?.version ?? 0) !== expected)
    throw new AppError("CONFLICT");
  return append(c, "profile", "profile:" + (expected + 1), p, expected + 1);
}

import { and, eq, desc } from "drizzle-orm";
import { db } from "@/db";
import { resolve } from "./scope";
import { readRestrictions } from "../accountAccess";
import { visibilityRecords, projects, member } from "@/db/schema";
import { profileSchema } from "@/shared/visibility/profile";
import { publicUrl } from "./urls";
import { observe } from "./observe";
import type { Proof } from "@/shared/visibility/proof";
export async function observer(
  projectId: string,
  origin: string,
  userId: string,
) {
  const t = visibilityRecords;
  const host = new URL(origin).hostname;
  const [item] = await db
    .select({
      organizationId: t.organizationId,
      role: member.role,
      raw: t.payload,
      id: t.id,
    })
    .from(t)
    .innerJoin(
      projects,
      and(
        eq(projects.id, t.projectId),
        eq(projects.organizationId, t.organizationId),
      ),
    )
    .innerJoin(
      member,
      and(
        eq(member.organizationId, t.organizationId),
        eq(member.userId, userId),
      ),
    )
    .where(
      and(eq(t.projectId, projectId), eq(t.host, host), eq(t.kind, "profile")),
    )
    .orderBy(desc(t.version))
    .limit(1);
  if (!item) return;
  const blocked = await readRestrictions(userId);
  if (blocked.includes("account")) return;
  const scope = await resolve({
    projectId,
    userId,
    role: item.role,
    organizationId: item.organizationId,
    blocked,
  });
  if (scope.host !== host) return;
  const p = profileSchema.parse(JSON.parse(item.raw));
  return (url: string, html: string): Proof | undefined => {
    if (publicUrl(url, host)) return observe(html, url, p, item.id);
  };
}

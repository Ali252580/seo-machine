import { eq, and, isNull } from "drizzle-orm";
import { db } from "@/db";
import { isHostedServerAuthMode } from "@/server/lib/runtime-env";
import { projects, gscConnections, member } from "@/db/schema";
import { verified } from "./urls";
import { AppError } from "@/server/lib/errors";
import { permission, type Access } from "./access";
export type Context = Access & {
  userId: string;
  projectId: string;
  organizationId: string;
};
export type Scope = Context & { host: string; manage: boolean };
export { verified, publicUrl } from "./urls";
export async function resolve(c: Context, write = false): Promise<Scope> {
  const manage = await permission(c, write);
  const [p] = await db
    .select({ domain: projects.domain, site: gscConnections.siteUrl })
    .from(projects)
    .leftJoin(
      gscConnections,
      and(
        eq(gscConnections.projectId, projects.id),
        eq(gscConnections.organizationId, c.organizationId),
      ),
    )
    .where(
      and(
        eq(projects.id, c.projectId),
        eq(projects.organizationId, c.organizationId),
        isNull(projects.archivedAt),
      ),
    );
  if (!p) throw new AppError("NOT_FOUND");
  if (await isHostedServerAuthMode()) {
    const [m] = await db
      .select({ role: member.role })
      .from(member)
      .where(
        and(
          eq(member.userId, c.userId),
          eq(member.organizationId, c.organizationId),
        ),
      );
    if (!m || m.role !== c.role) throw new AppError("FORBIDDEN");
  }
  const host = verified(p.domain ?? "", p.site ?? "");
  if (!host)
    throw new AppError(
      "FORBIDDEN",
      "اتصال سرچ کنسول دامنهٔ پروژه را تأیید کنید.",
    );
  return { ...c, host, manage };
}

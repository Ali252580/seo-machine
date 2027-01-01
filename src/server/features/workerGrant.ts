import { and, eq, isNull } from "drizzle-orm";
import { hasOrgPermission } from "@/lib/org-permissions";
import { db } from "@/db";
import { projects, member } from "@/db/schema";
import { z } from "zod";
const binding = z.object({
  org: z.string(),
  memberId: z.string(),
  domain: z.string(),
  role: z.string(),
  expires: z.number(),
});
export async function currentGrant(projectId: string, user: string) {
  const [row] = await db
    .select({
      org: projects.organizationId,
      memberId: member.id,
      domain: projects.domain,
      role: member.role,
    })
    .from(projects)
    .innerJoin(
      member,
      and(
        eq(member.organizationId, projects.organizationId),
        eq(member.userId, user),
      ),
    )
    .where(and(eq(projects.id, projectId), isNull(projects.archivedAt)))
    .limit(1);
  if (!row?.domain || !hasOrgPermission(row.role, { integration: ["manage"] }))
    return;
  return { ...row, domain: row.domain };
}
export async function bound(
  projectId: string,
  user: string,
  title: string | null,
) {
  let saved;
  try {
    saved = binding.parse(JSON.parse(title ?? "null"));
  } catch {
    return;
  }
  if (saved.expires <= Date.now()) return;
  const grant = await currentGrant(projectId, user);
  return grant &&
    grant.org === saved.org &&
    grant.memberId === saved.memberId &&
    grant.domain === saved.domain &&
    grant.role === saved.role
    ? grant
    : undefined;
}

import { and, eq, gt } from "drizzle-orm";
import { db } from "@/db";
import { adminEvents, invitation as inv, organization } from "@/db/schema";
import { requireHostedSession } from "@/middleware/ensure-user/hosted";

const missing = () =>
  new Response(null, {
    status: 404,
    headers: { "Cache-Control": "private, no-store" },
  });

// Platform invitations can predate the recipient's first workspace. A session is required,
// but resolving a default organization here would grant an unwanted fresh workspace.
export async function platformInvitePreview(headers: Headers, id: string) {
  const session = await requireHostedSession(headers, {
    query: { disableRefresh: true },
  }).catch(() => null);
  if (!session?.user.emailVerified || !id || id.length > 255) return missing();
  const [item] = await db
    .select({ organizationName: organization.name })
    .from(inv)
    .innerJoin(organization, eq(organization.id, inv.organizationId))
    .innerJoin(
      adminEvents,
      and(
        eq(adminEvents.action, "team:invite"),
        eq(adminEvents.actor, inv.inviterId),
        eq(adminEvents.target, inv.organizationId),
        eq(adminEvents.details, JSON.stringify({ subject: id })),
      ),
    )
    .where(
      and(
        eq(inv.id, id),
        eq(inv.email, session.user.email.trim().toLowerCase()),
        eq(inv.status, "pending"),
        gt(inv.expiresAt, new Date()),
      ),
    )
    .limit(1);
  return item
    ? Response.json(
        { ...item, inviterEmail: "SEO Machine" },
        { headers: { "Cache-Control": "private, no-store" } },
      )
    : missing();
}

import { z } from "zod";
import { profileCaps } from "@/shared/brainSetup";
import type { BillingCustomerContext } from "@/server/billing/subscription";
import { AppError } from "@/server/lib/errors";
import { hasOrgPermission } from "@/lib/org-permissions";
export const consent = z.object({
  projectId: z.string().min(1),
  domain: z.string().trim().min(1).max(255),
  cap: z.union([
    z.literal(profileCaps[0]),
    z.literal(profileCaps[1]),
    z.literal(profileCaps[2]),
  ]),
  version: z.string().max(64),
  memory: z.boolean(),
  requestId: z.string().uuid(),
});
export async function startProjectBrain(
  project: { id: string; domain: string | null },
  actor: BillingCustomerContext & { role: string },
  approved?: z.infer<typeof consent>,
) {
  if (!approved) return;
  if (!hasOrgPermission(actor.role, { integration: ["manage"] }))
    throw new AppError("FORBIDDEN");
  if (
    !project.domain ||
    project.id !== approved.projectId ||
    project.domain !== approved.domain
  )
    throw new AppError("CONFLICT");
  const { prepareSite } = await import("./prepareSite");
  const { organizationId, userId, userEmail } = actor;
  return prepareSite(
    { organizationId, userId, userEmail, projectId: project.id },
    approved,
  );
}

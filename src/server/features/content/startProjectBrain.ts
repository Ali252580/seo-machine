import { waitUntil } from "cloudflare:workers";
import { hasOrgPermission } from "@/lib/org-permissions";
import type { BillingCustomerContext } from "@/server/billing/subscription";

// Only after the project has been saved. A failed initialization must not cause
// the create request to be retried, which would create another project.
export async function startProjectBrain(
  project: { id: string; domain: string | null },
  actor: BillingCustomerContext & { role: string },
  previousDomain?: string | null,
) {
  const { domain, id } = project;
  if (
    !domain ||
    previousDomain ||
    !hasOrgPermission(actor.role, { integration: ["manage"] })
  )
    return;
  const { userEmail, userId, organizationId } = actor;
  try {
    const { initializeBrain } = await import("./projectBrain");
    await initializeBrain(
      { projectId: id, userEmail, userId, organizationId },
      domain,
      waitUntil,
    );
  } catch {
    console.warn("[project-brain] initialization could not start", id);
  }
}

import { createServerFn } from "@tanstack/react-start";
import { waitUntil } from "cloudflare:workers";
import { requireAuthenticatedContext } from "./middleware";
import {
  teamCommand,
  answerSchema,
  exportSchema,
  readSchema,
} from "@/shared/teamAdmin";
export const queueDirectoryExport = createServerFn({ method: "POST" })
  .middleware(requireAuthenticatedContext)
  .validator(exportSchema)
  .handler(async ({ context, data }) => {
    const { beginExport } = await import("@/server/billing/directory-export");
    return beginExport(context, data, waitUntil);
  });
export const fetchDirectoryExport = createServerFn({ method: "POST" })
  .middleware(requireAuthenticatedContext)
  .validator(readSchema)
  .handler(async ({ context, data }) => {
    const { readExport } = await import("@/server/billing/directory-export");
    return readExport(context, data);
  });
export const updateTeam = createServerFn({ method: "POST" })
  .middleware(requireAuthenticatedContext)
  .validator(teamCommand)
  .handler(async ({ context, data }) => {
    const { manageTeam } = await import("@/server/billing/team-admin");
    return manageTeam(context, data);
  });
export const ownershipOffer = createServerFn({ method: "POST" })
  .middleware(requireAuthenticatedContext)
  .handler(async ({ context }) => {
    const { pendingTransfer } = await import("@/server/billing/team-admin");
    const req = await pendingTransfer(context.organizationId);
    return req?.uid === context.userId
      ? { ...req, org: context.organizationId }
      : null;
  });
export const decideOwnership = createServerFn({ method: "POST" })
  .middleware(requireAuthenticatedContext)
  .validator(answerSchema)
  .handler(async ({ context, data }) => {
    const { answerTransfer } = await import("@/server/billing/team-admin");
    await answerTransfer(context, data);
  });

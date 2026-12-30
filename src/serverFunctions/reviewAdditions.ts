import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { setResponseStatus } from "@tanstack/react-start/server";
import { requireProjectContext } from "./middleware";
import { requireOrgPermission } from "@/server/auth/org-gate";
import { AppError } from "@/server/lib/errors";
import { getAutomaticSkillRuns } from "@/server/features/sam/automaticSkills";
import {
  insertNewPages,
  pagesRevision,
} from "@/server/features/sam/runProjectSetup";
import { digest } from "@/server/features/sam/auditValidity";
import { ProjectContextService } from "@/server/features/project-context/services/ProjectContextService";
import {
  readContentClusters,
  saveMap,
} from "@/server/features/content/contentClusters";
import { sameSitePage, contentClustersSchema } from "@/shared/contentClusters";
function stale(): never {
  setResponseStatus(409);
  throw new AppError("CONFLICT");
}
export const acceptAdditions = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(
    z.object({
      projectId: z.string().min(1),
      runId: z.string().uuid(),
      baseline: z.string().length(64),
      approved: z.literal(true),
    }),
  )
  .handler(async ({ context, data }) => {
    requireOrgPermission(context, { integration: ["manage"] });
    const {
      projectId,
      project: { domain },
    } = context;
    const run = (await getAutomaticSkillRuns(projectId)).find(
      (r) => r.runId === data.runId,
    );
    const patch = run?.additions;
    if (
      !domain ||
      !run ||
      !patch ||
      patch.applied ||
      patch.baseline !== data.baseline ||
      Date.now() - Date.parse(run.updatedAt) > 30 * 86400000
    )
      stale();
    if (patch.pages && run.name === "seo-project-setup") {
      const { keyPages } =
        await ProjectContextService.getProjectContext(projectId);
      if (
        pagesRevision(keyPages) !== patch.baseline ||
        keyPages.length + patch.pages.length > 100 ||
        patch.pages.some((p) => !sameSitePage(p.url, domain))
      )
        stale();
      return insertNewPages(
        projectId,
        patch.pages.map((p) => ({ ...p, topic: p.topic ?? "" })),
        "user",
      ).catch(stale);
    }
    if (!patch.groups || run.name !== "keyword-clustering") stale();
    const before = await readContentClusters(projectId);
    if (
      digest(before) !== patch.baseline ||
      patch.groups.some((g) =>
        [g.pillar, ...g.pages].some((p) => !sameSitePage(p.url, domain)),
      )
    )
      stale();
    const result = await saveMap(
      projectId,
      before,
      contentClustersSchema.parse([...before, ...patch.groups]),
    );
    if (result.status !== "saved") stale();
    return patch.groups.length;
  });

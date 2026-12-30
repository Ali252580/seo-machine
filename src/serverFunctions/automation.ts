import { closeUnbilled } from "@/server/features/sam/automationJournal";
import {
  clusteringEvidence,
  previewByPage,
} from "@/server/features/sam/clusteringEvidence";
import { getCreditBalance } from "@/server/billing/subscription";
import { createServerFn } from "@tanstack/react-start";
import { searchSetupPages } from "@/server/features/sam/runProjectSetup";
import { z } from "zod";
import { requireProjectContext } from "./middleware";
import { requireOrgPermission } from "@/server/auth/org-gate";
import { hasOrgPermission } from "@/lib/org-permissions";
import {
  AUTO_CLUSTERS_KEY,
  AUTO_PAGES_KEY,
  getAutomationEnabled,
  setAutomationEnabled,
  SKILL_AUTOMATION_KEY,
} from "@/server/features/sam/automationSettings";
import {
  getAutomaticSkillRuns,
  runAutomaticSkill,
} from "@/server/features/sam/automaticSkills";
import { skillRunSchema } from "@/shared/automaticSkills";
import { reviewStoredTopic } from "@/server/features/content/editorialTerms";

import {
  history,
  changePolicy,
  policyFor,
} from "@/server/features/sam/automationJournal";
import { policySchema } from "@/shared/automationPolicy";
const input = z.object({ projectId: z.string().min(1) });
export const saveRunPolicy = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(input.extend({ policy: policySchema }))
  .handler(async ({ context, data }) => {
    requireOrgPermission(context, { integration: ["manage"] });
    if (context.role !== "owner") return false;
    return changePolicy(context.projectId, data.policy);
  });
export const getRunHistory = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(input)
  .handler(async ({ context }) =>
    history(context.projectId, context.organizationId),
  );
export const previewMarketCheck = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(
    input.extend({
      skill: z.enum(["link-prospecting", "local-seo"]),
      updatedAt: z.string().datetime(),
    }),
  )
  .handler(async ({ context, data }) => {
    requireOrgPermission(context, { integration: ["manage"] });
    const runs = await getAutomaticSkillRuns(context.projectId);
    const run = runs.find(
      (r) => r.name === data.skill && r.updatedAt === data.updatedAt,
    );
    const { checkStoredMarket } =
      await import("@/server/features/sam/marketChecks");
    return checkStoredMarket(run, context.project.domain);
  });

export const previewClustering = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(input)
  .handler(async ({ context }) => {
    requireOrgPermission(context, { integration: ["manage"] });
    return previewByPage(
      await clusteringEvidence(context.projectId, context.project.domain),
    );
  });
export const checkSetupSearchConsole = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(input)
  .handler(async ({ context }) => {
    const domain = context.project.domain;
    if (!domain) return "دامنهٔ پروژه ثبت نشده است.";
    const { note } = await searchSetupPages(context.projectId, domain);
    return note;
  });

export const getProjectAutomation = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(input)
  .handler(async ({ context }) => ({
    policy: await policyFor(context.projectId),
    canBudget: context.role === "owner",
    creditBalance: hasOrgPermission(context.role, { integration: ["manage"] })
      ? await getCreditBalance(context.organizationId).catch(() => null)
      : null,
    enabled: await getAutomationEnabled(context.projectId),
    autoClusters: await getAutomationEnabled(
      context.projectId,
      AUTO_CLUSTERS_KEY,
    ),
    autoPages: await getAutomationEnabled(context.projectId, AUTO_PAGES_KEY),
    skillsEnabled: await getAutomationEnabled(
      context.projectId,
      SKILL_AUTOMATION_KEY,
    ),
    canManage: hasOrgPermission(context.role, { integration: ["manage"] }),
  }));

export const saveProjectAutomation = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(input.extend({ enabled: z.boolean() }))
  .handler(({ context, data }) => {
    requireOrgPermission(context, { integration: ["manage"] });
    return setAutomationEnabled(context.projectId, data.enabled);
  });

export const getProjectSkillRuns = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(input)
  .handler(async ({ context }) => {
    const runs = (await getAutomaticSkillRuns(context.projectId)).map(
      reviewStoredTopic,
    );
    if (!runs.some((run) => run.name === "local-seo" && !run.marketCheck))
      return runs;
    const { withStoredLocalChecks } =
      await import("@/server/features/sam/marketChecks");
    return runs.map((run) =>
      withStoredLocalChecks(run, context.project.domain),
    );
  });

export const runProjectSkill = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(
    input.extend({
      skill: skillRunSchema.shape.name,
      analyst: z.boolean().default(false),
      revision: z.number().int().optional(),
      saveClusters: z.boolean().default(false),
      saveNewPages: z.boolean().default(false),
    }),
  )
  .handler(({ context, data }) => {
    requireOrgPermission(context, { integration: ["manage"] });
    return runAutomaticSkill(
      context.projectId,
      data.skill,
      data.saveNewPages,
      data.saveClusters,
      { revision: data.revision, analyst: data.analyst },
    );
  });

export const getArticleTopicAutomation = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(input)
  .handler(async ({ context }) => {
    const [runs, enabled] = await Promise.all([
      getAutomaticSkillRuns(context.projectId),
      getAutomationEnabled(context.projectId, SKILL_AUTOMATION_KEY),
    ]);
    const run = runs.find((item) => item.name === "keyword-research");
    const scope = run?.topicMarket;
    const current =
      scope &&
      scope.domain === context.project.domain &&
      scope.locationCode === context.project.locationCode &&
      scope.languageCode === context.project.languageCode;
    return {
      enabled,
      topic: current && run ? reviewStoredTopic(run).writingTopic : undefined,
      updatedAt: current ? run?.updatedAt : undefined,
      failed: run?.status === "error",
    };
  });

export const saveAutoPages = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(input.extend({ enabled: z.boolean() }))
  .handler(({ context, data }) => {
    requireOrgPermission(context, { integration: ["manage"] });
    return setAutomationEnabled(
      context.projectId,
      data.enabled,
      AUTO_PAGES_KEY,
    );
  });
export const saveAutoClusters = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(input.extend({ enabled: z.boolean() }))
  .handler(({ context, data }) => {
    requireOrgPermission(context, { integration: ["manage"] });
    return setAutomationEnabled(
      context.projectId,
      data.enabled,
      AUTO_CLUSTERS_KEY,
    );
  });
export const saveProjectSkillAutomation = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(input.extend({ enabled: z.boolean() }))
  .handler(({ context, data }) => {
    requireOrgPermission(context, { integration: ["manage"] });
    return setAutomationEnabled(
      context.projectId,
      data.enabled,
      SKILL_AUTOMATION_KEY,
    );
  });

export const confirmUnbilled = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(
    input.extend({
      id: z.string().uuid(),
      proof: z.string().trim().min(5).max(150),
      confirmed: z.literal(true),
    }),
  )
  .handler(async ({ context, data }) => {
    if (context.role !== "owner") return false;
    await closeUnbilled(
      context.projectId,
      context.organizationId,
      context.userId,
      data.id,
      data.proof,
    );
    return true;
  });

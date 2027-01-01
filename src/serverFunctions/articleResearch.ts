import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireProjectContext } from "./middleware";
import { requireOrgPermission } from "@/server/auth/org-gate";
import { getOptionalEnvValue } from "@/server/lib/runtime-env";
import {
  hold,
  release,
  assertUsageCreditsAvailable,
} from "@/server/billing/subscription";
import { calculateUsageCharge } from "@/server/billing/usage-cost";
import { researchRecord } from "@/db/writingJournal";
import { enabled } from "@/server/features/content/writingV2/policy";
import { searchArticleSources } from "@/server/features/content/searchArticleSources";
import { researchCap } from "@/shared/articleOptions";
import { AppError } from "@/server/lib/errors";
import { mergeResearchResults } from "@/server/features/content/researchDiscovery";
const snapshot = z.object({
  web: z.array(
    z.object({
      url: z.string(),
      title: z.string(),
      referringDomains: z.null(),
      translatedTopic: z.string().optional(),
    }),
  ),
  queries: z.array(z.string()),
  cost: z.number(),
  at: z.string(),
});
export const discoverArticleSources = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(
    z.strictObject({
      projectId: z.string().uuid(),
      requestId: z.string().uuid(),
      keyword: z.string().trim().min(2).max(100),
      questions: z.array(z.string().trim().min(1).max(230)).min(1).max(12),
      cap: z.literal(researchCap),
    }),
  )
  .handler(async ({ context, data }) => {
    requireOrgPermission(context, { integration: ["manage"] });
    const { project, projectId, userId, userEmail, organizationId } = context;
    if (
      projectId !== data.projectId ||
      !(await enabled(project)) ||
      (await getOptionalEnvValue("WRITING_V2_PAUSED")) === "1" ||
      (await getOptionalEnvValue("WRITING_RESEARCH_ENABLED")) !== "1"
    )
      throw new AppError("FORBIDDEN");
    const key = (await getOptionalEnvValue("OPENAI_API_KEY"))?.trim();
    if (!key) throw new AppError("OPENAI_SEARCH_CONFIG");
    const customer = { projectId, organizationId, userId, userEmail };
    const { keyword, questions, requestId } = data;
    const query = JSON.stringify([keyword, questions]);
    const previous = await researchRecord(customer, requestId, query);
    const result = (s: z.infer<typeof snapshot>) => ({
      items: mergeResearchResults(
        s.web,
        s.web.find((i) => i.translatedTopic)?.translatedTopic,
      ),
      at: s.at,
      queries: s.queries,
      credits: calculateUsageCharge(s.cost).credits,
    });
    if (previous) {
      const stored = snapshot.safeParse(JSON.parse(previous));
      if (stored.success) return result(stored.data);
      throw new AppError("OPENAI_SEARCH_UNAVAILABLE");
    }
    const cap = calculateUsageCharge(researchCap).credits;
    const { monthlyRemaining } = await assertUsageCreditsAvailable(
      organizationId,
      customer,
    );
    const admin = monthlyRemaining === Number.MAX_SAFE_INTEGER;
    const holdId = crypto.randomUUID();
    const at = new Date().toISOString();
    const receipt = { at, holdId, queries: [] as string[], cost: 0 };
    if (!admin) await hold(customer, cap, holdId);
    let sent = false;
    try {
      await researchRecord(customer, requestId, query, {
        ...receipt,
        state: "reserved",
      });
      sent = true;
      const web = await searchArticleSources(key, keyword, project, customer, {
        research: {
          questions,
          holdId: admin ? undefined : holdId,
          limit: researchCap,
          balance: monthlyRemaining,
          receipt: (queries, cost) => {
            receipt.queries = queries;
            receipt.cost = cost;
          },
        },
      });
      const saved = { ...receipt, web, state: "discovered" };
      await researchRecord(customer, requestId, query, saved);
      return result(saved);
    } catch (err) {
      const rejected =
        !sent ||
        (err instanceof AppError &&
          [
            "OPENAI_SEARCH_CONFIG",
            "OPENAI_SEARCH_QUOTA",
            "RATE_LIMITED",
          ].includes(err.code));
      if (rejected && !admin) await release(holdId, customer);
      await researchRecord(customer, requestId, query, {
        ...receipt,
        state: rejected ? "released" : "pending_reconcile",
      });
      throw err;
    }
  });

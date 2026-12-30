import { controlled, policyFor, type Control } from "./automationJournal";
import { calendar } from "@/shared/automationPolicy";
import { runCredits } from "@/server/billing/runCredits";
import { and, asc, eq, inArray, isNull, lt, or } from "drizzle-orm";
import { db } from "@/db";
import { projectContextSections, projects } from "@/db/schema";
import {
  skillRunsSchema,
  type AutomaticSkill,
  type SkillRun,
} from "@/shared/automaticSkills";
import { failedReviewReport } from "./reviewEvidence";
import {
  enabledAutomationProjects,
  getAutomationEnabled,
  SKILL_AUTOMATION_KEY,
} from "./automationSettings";
const KEY = "system:automatic-skill-results";
// Allow cron jitter without skipping the next daily tick.
const DAY = 23 * 60 * 60 * 1000;
const MANUAL_COOLDOWN = 2 * 60 * 1000;
const match = (projectId: string) =>
  and(
    eq(projectContextSections.projectId, projectId),
    eq(projectContextSections.key, KEY),
  );

export async function getAutomaticSkillRuns(
  projectId: string,
): Promise<SkillRun[]> {
  const [row] = await db
    .select({ content: projectContextSections.content })
    .from(projectContextSections)
    .where(match(projectId))
    .limit(1);
  if (!row) return [];
  // Fail closed on corrupt storage instead of repurchasing previously completed research.
  return skillRunsSchema.parse(JSON.parse(row.content));
}

export async function runAutomaticSkill(
  projectId: string,
  requested?: AutomaticSkill,
  saveNewPages = false,
  saveClusters = false,
  { revision, analyst = false }: { revision?: number; analyst?: boolean } = {},
) {
  const manual = !!requested;
  if (!manual && !(await getAutomationEnabled(projectId, SKILL_AUTOMATION_KEY)))
    return false;
  const policy = await policyFor(projectId);
  const name =
    requested ??
    calendar(await getAutomaticSkillRuns(projectId), policy).find(
      (q) => q.due <= Date.now(),
    )?.name;
  if (!name) {
    await db
      .update(projectContextSections)
      .set({ updatedAt: new Date().toISOString() })
      .where(
        and(
          match(projectId),
          lt(
            projectContextSections.updatedAt,
            new Date(Date.now() - DAY).toISOString(),
          ),
        ),
      );
    return false;
  }
  return controlled(
    {
      projectId,
      name,
      manual,
      dataOnly: name === "seo-coach" && (!manual || !analyst),
      revision: revision ?? policy.revision,
    },
    (control) =>
      executeSkill(
        { projectId, name, requested, saveNewPages, saveClusters, analyst },
        control,
      ),
  );
}
async function executeSkill(
  {
    projectId,
    name,
    requested,
    saveNewPages,
    saveClusters,
    analyst,
  }: {
    projectId: string;
    name: AutomaticSkill;
    requested?: AutomaticSkill;
    saveNewPages: boolean;
    saveClusters: boolean;
    analyst: boolean;
  },
  control: Control,
) {
  const isEnabled = control.alive;
  const now = new Date().toISOString();
  let due = lt(
    projectContextSections.updatedAt,
    new Date(Date.now() - (requested ? MANUAL_COOLDOWN : DAY)).toISOString(),
  );
  if (requested) {
    const [state] = await db
      .select({
        updatedAt: projectContextSections.updatedAt,
        content: projectContextSections.content,
      })
      .from(projectContextSections)
      .where(match(projectId))
      .limit(1);
    if (state) {
      const runs = skillRunsSchema.parse(JSON.parse(state.content));
      // A completed different skill may run immediately. A newer claim timestamp
      // without a matching result keeps the project locked until the lease expires.
      if (
        runs.some((r) => r.updatedAt >= state.updatedAt) &&
        !runs.some(
          (r) =>
            r.name === requested &&
            Date.now() - Date.parse(r.updatedAt) < MANUAL_COOLDOWN,
        )
      ) {
        due = eq(projectContextSections.updatedAt, state.updatedAt);
      }
    }
  }
  const inserted = await db
    .insert(projectContextSections)
    .values({
      projectId,
      key: KEY,
      content: "[]",
      updatedAt: now,
      updatedBy: "sam",
    })
    .onConflictDoNothing()
    .returning({ id: projectContextSections.projectId });
  if (!inserted.length) {
    const claimed = await db
      .update(projectContextSections)
      .set({ updatedAt: now })
      .where(and(match(projectId), due))
      .returning({ id: projectContextSections.projectId });
    if (!claimed.length) return false;
  }
  const previous = await getAutomaticSkillRuns(projectId);
  const used: string[] = [];
  let report: Pick<
    SkillRun,
    | "status"
    | "report"
    | "writingTopic"
    | "topicMarket"
    | "diagnostics"
    | "marketCheck"
    | "auditId"
  >;
  try {
    if (name === "seo-coach" && (!requested || !analyst || control.limited)) {
      const { searchReview } = await import("./searchScope");
      used.push("compare_search_console_pages");
      report = await searchReview(projectId);
    } else if (control.limited && name !== "seo-audit") {
      const last = previous.find((r) => r.name === name);
      await control.checkpoint();
      if (last) return false;
      report = {
        status: "needs_input",
        report:
          "بودجهٔ مصوب کافی نیست. ممیزی فنی، پیش‌نمایش گروه‌بندی و خواندن گزارش‌ها رایگان است.",
      };
    } else if (name === "seo-audit") {
      const { runTechnicalReview } = await import("./runTechnicalReview");
      const [project] = await db
        .select({ domain: projects.domain })
        .from(projects)
        .where(eq(projects.id, projectId))
        .limit(1);
      report = await runTechnicalReview(
        projectId,
        project?.domain ?? null,
        used,
      );
    } else {
      const { runModelSkill } = await import("./runModelSkill");
      report = await runModelSkill({
        projectId,
        name,
        previous,
        used,
        isEnabled,
        requested,
        saveNewPages,
        saveClusters,
      });
    }
  } catch (error) {
    console.error("[automatic-skills] run failed", {
      projectId,
      skill: name,
      error,
    });
    report =
      name === "seo-audit"
        ? {
            status: "error",
            report:
              "خواندن یا پردازش داده‌های ممیزی ناموفق بود. صفحهٔ ممیزی سایت را بررسی و دوباره تلاش کنید. اعتباری مصرف نشد.",
          }
        : failedReviewReport(error);
  }
  const run: SkillRun = {
    ...report,
    ...(name === "link-prospecting" && report.marketCheck
      ? {
          qualified: report.marketCheck.items.filter((i) => i.qualified).length,
        }
      : {}),
    runId: control.id,
    durationMs: Date.now() - Date.parse(now),
    lastSuccess:
      report.status === "reviewed"
        ? new Date().toISOString()
        : previous.find((r) => r.name === name)?.lastSuccess,
    chargedCredits: runCredits(),
    name,
    updatedAt: new Date().toISOString(),
    tools: used,
  };
  await control.checkpoint(run);
  const saved = await db
    .update(projectContextSections)
    .set({
      content: JSON.stringify([
        ...previous.filter((item) => item.name !== name),
        run,
      ]),
    })
    .where(and(match(projectId), eq(projectContextSections.updatedAt, now)))
    .returning({ id: projectContextSections.projectId });
  return saved.length > 0;
}

export async function runDueAutomaticSkills(limit = 3) {
  const due = await db
    .select({ id: projects.id })
    .from(projects)
    .leftJoin(projectContextSections, matchProject())
    .where(
      and(
        isNull(projects.archivedAt),
        inArray(projects.id, enabledAutomationProjects(SKILL_AUTOMATION_KEY)),
        or(
          isNull(projectContextSections.projectId),
          lt(
            projectContextSections.updatedAt,
            new Date(Date.now() - DAY).toISOString(),
          ),
        ),
      ),
    )
    .orderBy(asc(projectContextSections.updatedAt))
    .limit(limit);
  const results = await Promise.allSettled(
    due.map(({ id }) => runAutomaticSkill(id)),
  );
  return {
    selected: due.length,
    completed: results.filter(
      (result) => result.status === "fulfilled" && result.value,
    ).length,
  };
}

function matchProject() {
  return and(
    eq(projectContextSections.projectId, projects.id),
    eq(projectContextSections.key, KEY),
  );
}

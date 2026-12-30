import { contentClustersSchema } from "./contentClusters";
import { KEY_PAGE_ROLES } from "@/types/schemas/projectContext";
import { z } from "zod";
import { sort } from "remeda";
import { writingTopicSchema } from "./writingTopic";

export const automaticSkills = [
  { name: "seo-project-setup", title: "تکمیل شناخت پروژه" },
  { name: "keyword-research", title: "فرصت‌های کلمات کلیدی و موضوع مقاله" },
  { name: "seo-coach", title: "وضعیت سایت و گام بعدی" },
  { name: "seo-audit", title: "بررسی مشکلات سایت" },
  { name: "keyword-clustering", title: "گروه‌بندی کلمات و صفحات هدف" },
  { name: "competitive-landscape", title: "بررسی رقبای بازار" },
  { name: "competitor-analysis", title: "مقایسه با رقبا" },
  { name: "link-prospecting", title: "فرصت‌های دریافت لینک" },
  { name: "local-seo", title: "بررسی سئوی محلی" },
] as const;
export type AutomaticSkill = (typeof automaticSkills)[number]["name"];
export const skillReportSchema = z.object({
  status: z.enum(["reviewed", "partial", "needs_input"]),
  report: z.string().min(1).max(12000),
});
const marketCheckSchema = z.object({
  urls: z.array(z.string().url().max(2048)).max(5),
  note: z.string().max(600),
  items: z
    .array(
      z.object({
        title: z.string().max(160),
        detail: z.string().max(850),
        kind: z.string().optional(),
        asset: z.string().optional(),
        contact: z.string().optional(),
        qualified: z.boolean().optional(),
        sources: z.array(z.string().url().max(2048)).max(5),
      }),
    )
    .max(5),
});
export type MarketCheck = z.infer<typeof marketCheckSchema>;
export const skillRunSchema = skillReportSchema.extend({
  additions: z
    .object({
      baseline: z.string(),
      applied: z.boolean(),
      pages: z
        .array(
          z.object({
            url: z.string(),
            topic: z.string().nullable(),
            role: z.enum(KEY_PAGE_ROLES),
          }),
        )
        .max(15)
        .optional(),
      groups: contentClustersSchema.optional(),
    })
    .optional(),
  scope: z
    .object({
      property: z.string().optional(),
      type: z.string().optional(),
      dataState: z.string().optional(),
      sourceScope: z.string().optional(),
      dimension: z.string().optional(),
      timeZone: z.string().optional(),
      uiTimeZone: z.string().optional(),
      aggregation: z.string().optional(),
      periods: z
        .record(
          z.string(),
          z.object({ startDate: z.string(), endDate: z.string() }),
        )
        .optional(),
      filters: z
        .array(
          z.object({
            dimension: z.string(),
            operator: z.string(),
            expression: z.string(),
          }),
        )
        .optional(),
      scopeHash: z.string(),
      snapshotId: z.string(),
      fetchedAt: z.string(),
      truncated: z.boolean(),
      coverage: z.number().nullable(),
    })
    .optional(),
  observedAt: z.string().datetime().optional(),
  qualified: z.number().optional(),
  runId: z.string().optional(),
  durationMs: z.number().optional(),
  lastSuccess: z.string().optional(),
  marketCheck: marketCheckSchema.optional(),
  name: z.enum(automaticSkills.map((skill) => skill.name)),
  status: z.enum(["reviewed", "partial", "needs_input", "error"]),
  updatedAt: z.string().datetime(),
  tools: z.array(z.string()).max(4),
  chargedCredits: z.number().nonnegative().optional(),
  auditId: z.string().optional(),
  discovery: z
    .object({
      domain: z.string(),
      urls: z.array(z.string().url().max(2048)).max(5),
    })
    .optional(),
  diagnostics: z
    .array(
      z.object({
        url: z.string(),
        finalUrl: z.string(),
        status: z.number().optional(),
        ms: z.number(),
        reason: z.string(),
      }),
    )
    .max(16)
    .optional(),
  writingTopic: writingTopicSchema.optional(),
  topicMarket: z
    .object({
      domain: z.string().nullable(),
      locationCode: z.number(),
      languageCode: z.string(),
    })
    .optional(),
});
export const skillRunsSchema = z.array(skillRunSchema).max(9);
export type SkillRun = z.infer<typeof skillRunSchema>;

export function nextAutomaticSkill(runs: SkillRun[], now = Date.now()) {
  return (
    automaticSkills.find(
      (skill) => !runs.some((run) => run.name === skill.name),
    ) ??
    sort(
      automaticSkills
        .map((skill) => ({
          skill,
          run: runs.find((run) => run.name === skill.name)!,
        }))
        .filter(
          ({ run }) =>
            now - Date.parse(run.updatedAt) >=
            (run.status === "reviewed" ? 30 : 7) * 86400000,
        ),
      (a, b) => Date.parse(a.run.updatedAt) - Date.parse(b.run.updatedAt),
    )[0]?.skill
  );
}

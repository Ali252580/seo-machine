import { evidenceFor } from "./auditValidity";
import { sort } from "remeda";
import { auditIssueCopy } from "@/shared/auditIssueCopy";
import { findingPriority } from "../audit/services/auditProgress";
import type { collectAuditEvidence } from "../audit/services/auditEvidence";
import type {
  RecommendationCandidate,
  RecommendationEvidence,
} from "./periodicRecommendationEvidence";

export type AuditRun = Extract<
  Awaited<ReturnType<typeof collectAuditEvidence>>,
  { status: "connected" }
>["run"];

export function canReviewPage(item: RecommendationCandidate) {
  return (
    !item.auditId ||
    ["duplicate-title", "title-too-long", "title-too-short"].includes(
      item.auditType ?? "",
    )
  );
}
function pageKey(url: string) {
  try {
    return new URL(url).href;
  } catch {
    return null;
  }
}

export function technicalActions(
  evidence: RecommendationEvidence,
): RecommendationCandidate[] {
  const run = evidence.audit;
  if (!run) return [];
  const traffic = new Map<string, number>();
  for (const row of evidence.gscRows) {
    const key = pageKey(row.page);
    if (key) traffic.set(key, (traffic.get(key) ?? 0) + row.clicks);
  }
  const analytics = new Map(
    evidence.joinedRows
      .filter((row) => row.sessions > 0)
      .map((row) => [pageKey(row.page), row]),
  );
  const seen = new Set<string>();
  const tasks: RecommendationCandidate[] = [];
  // Within one priority tier prefer pages with real key events, then search clicks.
  const rows = sort(
    run.findings.map((item) => {
      const key = pageKey(item.url);
      return {
        item,
        score: findingPriority(item),
        clicks: key ? (traffic.get(key) ?? 0) : 0,
        ga: key ? analytics.get(key) : undefined,
      };
    }),
    (a, b) =>
      Math.floor(a.score / 100) - Math.floor(b.score / 100) ||
      (b.ga?.keyEvents ?? 0) - (a.ga?.keyEvents ?? 0) ||
      b.clicks - a.clicks ||
      a.score - b.score,
  );
  for (const { item, clicks, ga } of rows) {
    if (seen.has(item.url)) continue;
    seen.add(item.url);
    const [title, action] = auditIssueCopy(item.type);
    const state =
      item.change === "new"
        ? "تازه"
        : item.change === "persistent"
          ? "تکراری"
          : "مشاهده‌شده";
    const details = [
      "ممیزی " +
        new Date(run.startedAt).toLocaleDateString("fa-IR", {
          timeZone: "Asia/Tehran",
        }) +
        " · " +
        state,
      (item.target ? "پاسخ مقصد " : "پاسخ صفحه ") + item.statusCode,
      clicks
        ? clicks.toLocaleString("fa-IR") +
          " کلیک در نمونهٔ عبارت‌های سرچ کنسول در ۲۸ روز"
        : null,
      ga
        ? ga.sessions.toLocaleString("fa-IR") +
          " نشست ارگانیک و " +
          ga.keyEvents.toLocaleString("fa-IR") +
          " رویداد کلیدی در آنالیتیکس"
        : null,
    ];
    tasks.push({
      id: "audit:" + run.id + ":" + tasks.length,
      auditId: run.id,
      auditType: item.type,
      ...(item.issueId
        ? {
            origin: evidenceFor(run.id, {
              id: item.issueId,
              pageUrl: item.url,
              issueType: item.type,
              detailsJson: item.detailsJson ?? null,
            }),
          }
        : {}),
      skill: "seo-audit",
      page: item.url,
      title,
      action: action + " پس از بررسی، ممیزی را با همان نشانی شروع تکرار کنید.",
      evidence: details.filter(Boolean).join(" · "),
    });
    if (tasks.length >= 2) break;
  }
  return tasks;
}

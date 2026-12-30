import type { SkillRun } from "./automaticSkills";
export const statusLabel = {
  never_run: "اجرا نشده",
  scheduled: "زمان‌بندی شده",
  queued: "در صف",
  running: "در حال اجرا",
  partial: "بررسی ناقص",
  succeeded: "بررسی شد",
  no_opportunity: "بدون فرصت تازه",
  blocked: "نیاز به اطلاعات",
  failed: "اجرا نشد",
  skipped: "رد شده در این نوبت",
  cancelled: "لغو شد",
  needs_review: "نیازمند بررسی",
};
export function evaluateRun(r?: SkillRun, now = Date.now(), cadence?: number) {
  const topic = r?.writingTopic;
  const status = !r
    ? "never_run"
    : r.status === "needs_input"
      ? "blocked"
      : r.status === "error"
        ? "failed"
        : r.status === "partial"
          ? "partial"
          : r.name === "keyword-research"
            ? !topic || !r.tools.length
              ? "needs_review"
              : topic.status === "covered"
                ? "no_opportunity"
                : topic.status !== "ready" ||
                    topic.demand.source === "project_context"
                  ? "needs_review"
                  : "succeeded"
            : r.name === "link-prospecting" && !r.qualified
              ? "partial"
              : "succeeded";
  const age = now - Date.parse(r?.observedAt ?? r?.updatedAt ?? "");
  const days = cadence ?? (r?.status === "reviewed" ? 30 : 7);
  const freshness =
    !Number.isFinite(age) || age < 0
      ? "unknown"
      : age >= days * 86400000
        ? "stale"
        : "fresh";
  return {
    status,
    freshness,
    usable: status === "succeeded" && freshness === "fresh",
    label:
      statusLabel[status] +
      (freshness === "stale"
        ? " · قدیمی"
        : freshness === "unknown" && r
          ? " · تاریخ نامعلوم"
          : ""),
  };
}

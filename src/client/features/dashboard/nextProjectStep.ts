export function nextProjectStep(
  domain: string | null,
  connected: boolean,
  audit?: {
    status: string;
    pagesCrawled: number;
    totalIssueTypes: number;
  } | null,
) {
  if (!domain)
    return {
      to: "/p/$projectId/settings",
      label: "ثبت دامنه",
      reason: "برای بررسی سایت، دامنه را وارد کنید.",
    } as const;
  const check = "/p/$projectId/audit";
  if (audit?.status === "running")
    return {
      to: check,
      label: "دیدن پیشرفت",
      reason: "خزش سایت در حال اجراست.",
    } as const;
  if (!connected)
    return {
      to: "/p/$projectId/settings/integrations",
      label: "اتصال سرچ کنسول",
      reason: "برای دیدن کلیک‌ها و رتبه‌ها، حساب گوگل را وصل کنید.",
    } as const;
  if (audit === null)
    return {
      to: check,
      label: "شروع ممیزی",
      reason: "هنوز صفحه‌ای بررسی نشده است.",
    } as const;
  if (audit === undefined)
    return {
      to: check,
      label: "مشاهدهٔ ممیزی",
      reason: "وضعیت ممیزی در دسترس نیست.",
    } as const;
  if (audit.status !== "completed" || !audit.pagesCrawled)
    return {
      to: check,
      label: "بررسی وضعیت خزش",
      reason:
        audit.status === "completed"
          ? "صفحه‌ای پیدا نشد."
          : "آخرین ممیزی کامل نشد.",
    } as const;
  if (audit.totalIssueTypes)
    return {
      to: check,
      label: "بررسی ایرادها",
      reason:
        audit.totalIssueTypes.toLocaleString("fa") +
        " نوع ایراد در آخرین ممیزی",
    } as const;
  return {
    to: "/p/$projectId/recommendations",
    label: "فرصت‌های بهبود",
    reason: "در آخرین ممیزی ایرادی پیدا نشد.",
  } as const;
}

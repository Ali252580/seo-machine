import { ReportHeading, panel, disclosure } from "./AutomationUI";
import { AutomationCalendar } from "./AutomationCalendar";
import { AutomationPolicyForm } from "./AutomationPolicyForm";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import {
  getProjectAutomation,
  saveProjectAutomation,
  saveProjectSkillAutomation,
  saveAutoClusters,
  saveAutoPages,
} from "@/serverFunctions/automation";
import { getStandardErrorMessage } from "@/client/lib/error-messages";

export function ProjectAutomationSettings({
  projectId,
}: {
  projectId: string;
}) {
  const client = useQueryClient();
  const queryKey = ["projectAutomation", projectId];
  const settings = useQuery({
    queryKey,
    queryFn: () => getProjectAutomation({ data: { projectId } }),
  });
  const save = useMutation({
    mutationFn: (enabled: boolean) =>
      saveProjectAutomation({ data: { projectId, enabled } }),
    onSuccess: () => client.invalidateQueries({ queryKey }),
  });
  const pages = useMutation({
    mutationFn: (enabled: boolean) =>
      saveAutoPages({ data: { projectId, enabled } }),
    onSuccess: () => client.invalidateQueries({ queryKey }),
  });
  const clusters = useMutation({
    mutationFn: (enabled: boolean) =>
      saveAutoClusters({ data: { projectId, enabled } }),
    onSuccess: () => client.invalidateQueries({ queryKey }),
  });
  const saveSkills = useMutation({
    mutationFn: (enabled: boolean) =>
      saveProjectSkillAutomation({ data: { projectId, enabled } }),
    onSuccess: () => client.invalidateQueries({ queryKey }),
  });
  const disabled = !settings.data?.canManage || settings.isFetching;
  return (
    <section className={panel}>
      <ReportHeading
        title="تنظیمات بررسی خودکار"
        detail="تغییرها از نوبت بعد اعمال می‌شوند. اجرای فعلی ممکن است کامل شود."
      >
        {settings.data?.creditBalance != null && (
          <span className="rounded-lg bg-base-200/70 px-3 py-1">
            موجودی سازمان{" "}
            <strong className="ms-1">
              {settings.data.creditBalance.toLocaleString("fa")} اعتبار
            </strong>
          </span>
        )}
      </ReportHeading>
      <div className="border-s-2 border-primary/40 ps-3 text-sm text-base-content/80">
        تحقیق کلمات، بررسی رقبا، سئوی محلی و تحلیل هوش مصنوعی اعتبار مصرف
        می‌کنند. سقف مصرف به سیاست پروژه و موجودی کیف پول بستگی دارد. محتوا
        منتشر و پیامی ارسال نمی‌شود.
      </div>
      <div className="grid items-start gap-3 lg:grid-cols-2">
        <div className="rounded-xl border border-base-300 p-3 sm:p-4">
          <label className="flex min-h-11 items-center gap-3 font-bold text-base cursor-pointer">
            <input
              type="checkbox"
              className="toggle toggle-primary"
              checked={settings.data?.enabled ?? false}
              disabled={disabled || save.isPending}
              onChange={(event) => save.mutate(event.target.checked)}
            />
            بررسی هفتگی
          </label>
          <p className="text-base-content/75 mt-1">
            سرچ کنسول، آنالیتیکس و رتبه‌ها هر هفته بررسی می‌شوند. بدون اعتبار،
            فقط پیشنهادهای مبتنی بر داده آماده می‌شوند.
          </p>
          {settings.data && (
            <span
              role="status"
              className={
                "badge badge-soft mt-3 " +
                (settings.data.enabled ? "badge-success" : "badge-neutral")
              }
            >
              {settings.data.enabled
                ? "بررسی هفتگی فعال است"
                : "بررسی هفتگی خاموش است"}
            </span>
          )}
          {settings.isPending && <p role="status">در حال دریافت تنظیمات…</p>}
        </div>
        <div
          id="seo-skills"
          className="scroll-mt-4 rounded-xl border border-base-300 p-3 sm:p-4"
        >
          <label className="flex items-center gap-3 font-bold text-base min-h-11 cursor-pointer">
            <input
              type="checkbox"
              className="toggle toggle-primary"
              checked={settings.data?.skillsEnabled ?? false}
              disabled={disabled || saveSkills.isPending}
              onChange={(event) => saveSkills.mutate(event.target.checked)}
            />
            بررسی روزانه
          </label>
          <p className="mt-1 text-base-content/75">
            هر روز حداکثر یک بررسی برای سایت، رقبا یا محتوا اجرا می‌شود.
          </p>
          <div className="mt-3 border-t border-base-300 pt-2 space-y-2">
            <label className="flex items-center gap-3 text-sm leading-6 min-h-11 cursor-pointer has-[:disabled]:cursor-default has-[:disabled]:text-base-content/60">
              <input
                type="checkbox"
                className="toggle toggle-primary shrink-0"
                checked={settings.data?.autoPages ?? false}
                disabled={
                  disabled || !settings.data?.skillsEnabled || pages.isPending
                }
                onChange={(event) => pages.mutate(event.target.checked)}
              />
              افزودن صفحات کلیدی جدید هنگام شناخت سایت
            </label>
            {pages.error && (
              <p role="alert">{getStandardErrorMessage(pages.error)}</p>
            )}
            <label className="flex items-center gap-3 text-sm leading-6 min-h-11 cursor-pointer has-[:disabled]:cursor-default has-[:disabled]:text-base-content/60">
              <input
                type="checkbox"
                className="toggle toggle-primary shrink-0"
                checked={settings.data?.autoClusters ?? false}
                disabled={
                  disabled ||
                  !settings.data?.skillsEnabled ||
                  clusters.isPending
                }
                onChange={(event) => clusters.mutate(event.target.checked)}
              />
              ثبت خودکار گروه‌های جدید در نقشهٔ پیلار و کلاستر
            </label>
            {clusters.error && (
              <p role="alert">{getStandardErrorMessage(clusters.error)}</p>
            )}
          </div>
          {saveSkills.isPending && (
            <p role="status">در حال ذخیرهٔ تنظیم مهارت‌ها…</p>
          )}
          {saveSkills.error && (
            <p role="alert" className="text-error">
              {getStandardErrorMessage(saveSkills.error)}
            </p>
          )}
        </div>
      </div>
      <h3 className="font-bold text-base">تقویم و محدودیت‌ها</h3>
      <details className={disclosure}>
        <summary>زمان‌بندی و محدودیت هر اجرا</summary>
        <p>
          دور اول حداقل ۹ نوبت زمان می‌برد. فاصلهٔ پیش‌فرض بررسی دوباره برای
          گزارش‌های کامل ۳۰ روز و برای موارد ناقص یا ناموفق ۷ روز است. برای
          تغییر فاصله، تنظیمات سقف مصرف و تناوب را ببینید.
        </p>
      </details>
      {settings.data?.policy && (
        <>
          <AutomationCalendar
            projectId={projectId}
            policy={settings.data.policy}
            enabled={settings.data.skillsEnabled}
          />
          <AutomationPolicyForm
            key={settings.data.policy.revision}
            projectId={projectId}
            policy={settings.data.policy}
            owner={settings.data.canBudget}
          />
        </>
      )}
      {save.isPending && <p role="status">در حال ذخیره…</p>}
      {settings.data && !settings.data.canManage && (
        <p className="text-sm">
          مدیر یا مالک حساب می‌تواند این تنظیم را تغییر دهد.
        </p>
      )}
      {(settings.error || save.error) && (
        <p role="alert" className="text-error">
          {getStandardErrorMessage(settings.error || save.error)}
        </p>
      )}
      {settings.isError && (
        <button className="btn btn-sm" onClick={() => void settings.refetch()}>
          تلاش مجدد
        </button>
      )}
      <div className="flex flex-wrap gap-2 border-t border-base-300 pt-4">
        <Link
          className="btn btn-primary btn-soft min-h-11 w-full sm:w-auto"
          to="/p/$projectId/recommendations"
          params={{ projectId }}
          hash="seo-proposals"
        >
          مشاهدهٔ نتیجه و پیشنهادها
        </Link>
        <Link
          className="btn btn-outline min-h-11 w-full sm:w-auto"
          to="/p/$projectId/content"
          params={{ projectId }}
          search={{ mode: "article" }}
          hash="topic-research"
        >
          موضوع پیشنهادی و صفحات مشابه
        </Link>
      </div>
    </section>
  );
}

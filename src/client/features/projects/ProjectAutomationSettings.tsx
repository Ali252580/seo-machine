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
    <section className="space-y-3 rounded-xl border border-base-300 bg-base-100 p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-semibold">تنظیمات بررسی خودکار</h2>
        {settings.data && (
          <span
            role="status"
            className={`badge ${settings.data.enabled ? "badge-success" : "badge-neutral"}`}
          >
            {settings.data.enabled
              ? "بررسی هفتگی فعال است"
              : "بررسی هفتگی خاموش است"}
          </span>
        )}
      </div>
      <p className="text-sm text-base-content/70">
        از نوبت بعد، سرچ کنسول، آنالیتیکس و رتبه‌ها هفتگی بررسی می‌شوند. تحلیل
        هوش مصنوعی اعتبار مصرف می‌کند. بدون اعتبار، فقط پیشنهادهای مبتنی بر داده
        آماده می‌شوند. محتوا منتشر نمی‌شود.
      </p>
      <label className="flex items-center gap-3">
        <input
          type="checkbox"
          className="toggle toggle-primary"
          checked={settings.data?.enabled ?? false}
          disabled={disabled || save.isPending}
          onChange={(event) => save.mutate(event.target.checked)}
        />
        بررسی خودکار هفتگی این سایت
      </label>
      {settings.isPending && <p role="status">در حال دریافت تنظیمات…</p>}
      <div
        id="seo-skills"
        className="scroll-mt-4 space-y-3 border-t border-base-300 pt-4"
      >
        <label className="flex items-center gap-3">
          <input
            type="checkbox"
            className="toggle toggle-primary"
            checked={settings.data?.skillsEnabled ?? false}
            disabled={disabled || saveSkills.isPending}
            onChange={(event) => saveSkills.mutate(event.target.checked)}
          />
          بررسی روزانهٔ سایت، رقبا و محتوا (هر روز حداکثر یک مورد)
        </label>
        <label className="flex items-center gap-3 text-sm">
          <input
            type="checkbox"
            className="toggle toggle-sm toggle-primary"
            checked={settings.data?.autoPages ?? false}
            disabled={
              disabled || !settings.data?.skillsEnabled || pages.isPending
            }
            onChange={(event) => pages.mutate(event.target.checked)}
          />
          افزودن صفحات کلیدی جدید در اجرای زمان‌بندی‌شدهٔ شناخت پروژه
        </label>
        {pages.error && (
          <p role="alert">{getStandardErrorMessage(pages.error)}</p>
        )}
        <label className="flex items-center gap-3 text-sm">
          <input
            type="checkbox"
            className="toggle toggle-sm toggle-primary"
            checked={settings.data?.autoClusters ?? false}
            disabled={
              disabled || !settings.data?.skillsEnabled || clusters.isPending
            }
            onChange={(event) => clusters.mutate(event.target.checked)}
          />
          ثبت گروه‌های جدید در نقشهٔ پیلار و کلاستر در اجرای زمان‌بندی‌شده
        </label>
        {clusters.error && (
          <p role="alert">{getStandardErrorMessage(clusters.error)}</p>
        )}
        <p className="text-sm leading-7">
          موضوع پیشنهادی تحقیق کلمات و صفحات مشابه را در{" "}
          <Link
            className="link link-primary"
            to="/p/$projectId/content"
            params={{ projectId }}
            search={{ mode: "article" }}
            hash="topic-research"
          >
            مقالات و صفحات خدمات
          </Link>{" "}
          ببینید.
        </p>
        <p className="text-sm leading-7">
          {settings.data?.creditBalance != null && (
            <>
              موجودی سازمان · {settings.data.creditBalance.toLocaleString("fa")}{" "}
              اعتبار.{" "}
            </>
          )}
          تحقیق کلمات، بررسی رقبا، سئوی محلی و تحلیل هوش مصنوعی اعتبار مصرف
          می‌کنند. سقف مصرف تابع سیاست مصوب و محدودیت کیف پول است. محتوا منتشر و
          پیامی ارسال نمی‌شود.
        </p>
        <details className="text-xs leading-6 text-base-content/75">
          <summary className="cursor-pointer font-medium">
            زمان‌بندی و محدودیت هر اجرا
          </summary>
          <p>
            در هر نوبت روزانه حداکثر یک مهارت با بودجهٔ محدود درخواست‌ها اجرا
            می‌شود. دور اول حداقل ۹ نوبت زمان می‌برد. بررسی مجدد گزارش‌ها زودتر
            از ۳۰ روز و موارد ناقص یا ناموفق زودتر از ۷ روز انجام نمی‌شود.
            هدف‌ها و رقبای پیشنهادی را در زمینهٔ پروژه ثبت کنید.
          </p>
        </details>
        {saveSkills.isPending && (
          <p role="status">در حال ذخیرهٔ تنظیم مهارت‌ها…</p>
        )}
        {saveSkills.error && (
          <p role="alert" className="text-error">
            {getStandardErrorMessage(saveSkills.error)}
          </p>
        )}
      </div>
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
      <Link
        className="link text-sm"
        to="/p/$projectId/recommendations"
        params={{ projectId }}
        hash="seo-proposals"
      >
        مشاهدهٔ نتیجه و پیشنهادها
      </Link>
      <p className="text-xs text-base-content/60">
        خاموش کردن، نوبت‌های بعدی را متوقف می‌کند. اجرای فعلی ممکن است کامل شود.
      </p>
    </section>
  );
}

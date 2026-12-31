import { useState } from "react";
import type { Health } from "@/server/billing/customer-health";
import type { AdminBillingOverview } from "@/server/billing/admin-overview";
import { date } from "./format";
const states: Record<string, string> = {
  missing: "بدون اتصال",
  reconnect: "نیاز به اتصال مجدد",
  unknown: "عملکرد تأیید نشده",
  incomplete: "دادهٔ ناکافی",
  stale: "دادهٔ قدیمی",
  failed: "خطای دریافت",
  ok: "دادهٔ معتبر",
  configured: "مجوز ثبت شده",
  running: "در حال اجرا",
  pending: "در صف",
  completed: "کامل",
};
const number = (n: number) => n.toLocaleString("fa-IR");
export function HealthInfo({ h }: { h: Health }) {
  const { gsc: g, tracking: t, audit: a } = h;
  return (
    <span className="block text-xs leading-6 whitespace-normal min-w-0">
      {!h.domain && (
        <strong className="block text-warning">
          راه‌اندازی ناقص · بدون دامنه
        </strong>
      )}
      <span
        className={
          g.status === "reconnect" || g.status === "failed"
            ? "text-error font-bold"
            : ""
        }
      >
        سرچ کنسول · {states[g.status]}
        {g.samples != null && (
          <span className="block">
            دسترسی · {states[g.access]} ·{" "}
            {g.samples > 0
              ? number(g.samples) + " مورد قابل مقایسه"
              : "نمونه برای مقایسه کافی نیست"}
          </span>
        )}
      </span>
      {g.stale && g.status !== "stale" && " · دادهٔ قدیمی"}
      <span className="block">
        آنالیتیکس · {states[h.analytics]}{" "}
        {h.analytics === "configured" ? " · دریافت آمار بررسی نشده" : ""}
      </span>
      {g.checked && <span className="block">آخرین تلاش {date(g.checked)}</span>}
      {g.success && (
        <span className="block">آخرین دریافت موفق {date(g.success)}</span>
      )}
      {g.end && <span className="block">داده تا {date(g.end)}</span>}
      {a && (
        <span className="block">
          ممیزی {date(a.at)} · {states[a.status]} {h.code}
        </span>
      )}
      {t && (
        <span className="block">
          آخرین تلاش رتبه‌گیری {date(t.at)} · {states[t.status]}
          {t.last && t.status !== "completed" && (
            <span className="block">آخرین نتیجهٔ موفق {date(t.last)}</span>
          )}
          {h.rankStale && " · بیش از ۳۰ روز از آخرین نتیجهٔ موفق گذشته است"}
        </span>
      )}
    </span>
  );
}
export function Stage({ steps }: { steps: string[] }) {
  return (
    <span className="badge badge-soft badge-primary">
      {!steps.includes("domain")
        ? "بدون دامنه"
        : steps.includes("repeat")
          ? "گزارش تکرارشده"
          : steps.includes("report")
            ? "اولین گزارش"
            : steps.includes("connected")
              ? "اتصال ثبت شده"
              : "دامنه ثبت شده"}
      {steps.includes("paid") && " · سازمان دارای خرید"}
    </span>
  );
}
export function CustomerHealth({ data }: { data: AdminBillingOverview }) {
  const [recent, setRecent] = useState(false);
  const users = data.users.filter(
    (u) =>
      !recent ||
      (u.createdAt.slice(0, 10) >= data.range.from &&
        u.createdAt.slice(0, 10) <= data.range.to),
  );
  const count = (key: string) =>
    users.filter((u) => u.milestones.includes(key)).length;
  const projects = data.projects.filter((p) => !p.archivedAt && p.health);
  const setup = projects.filter((p) => !p.health?.domain);
  const attention = projects.filter(
    (p) =>
      p.health?.domain &&
      (["failed", "stale", "reconnect"].includes(p.health.gsc.status) ||
        p.health.analytics === "reconnect" ||
        p.health.rankStale ||
        p.health.tracking?.status === "failed" ||
        p.health.audit?.status === "failed"),
  );
  return (
    <section className="space-y-5" data-ph-mask="">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-bold">مسیر راه‌اندازی مشتری</h2>
        <label className="label">
          <input
            className="checkbox checkbox-sm"
            type="checkbox"
            checked={recent}
            onChange={(e) => setRecent(e.target.checked)}
          />{" "}
          فقط کاربران ثبت‌نام‌شده در بازه
        </label>
      </div>
      <p className="text-sm">
        اتصال ثبت‌شده با دادهٔ ناکافی برای مقایسه ·{" "}
        {number(
          projects.filter((p) => p.health?.gsc.sampleState === "incomplete")
            .length,
        )}{" "}
        پروژه
      </p>
      <div className="grid gap-3 grid-cols-2 md:grid-cols-4">
        {(
          [
            ["ثبت‌نام", users.length],
            ["عضو سازمان", users.filter((u) => u.workspaces.length).length],
            ["دامنهٔ فعال", count("domain")],
            ["اتصال ثبت شده", count("connected")],
            ["اولین گزارش موفق", count("report")],
            ["گزارش در چند روز", count("repeat")],
            ["سازمان دارای خرید", count("paid")],
            ["بدون دامنه", users.length - count("domain")],
          ] as const
        ).map(([label, n]) => (
          <div
            key={label}
            className="bg-base-100 border border-base-300 p-4 rounded-xl text-sm"
          >
            {label}
            <strong className="text-2xl block mt-2">{number(n)}</strong>
          </div>
        ))}
      </div>
      <p className="text-sm leading-7 text-base-content/70">
        بازه برای تاریخ عضویت است. شاخص‌ها وضعیت فعلی پروژه‌های سازمان‌های هر
        کاربر را نشان می‌دهند. گزارش موفق یعنی ممیزی با صفحهٔ خزش‌شده، بررسی
        رتبه با کلمهٔ بررسی‌شده یا دادهٔ قابل مقایسهٔ سرچ کنسول. خرید مستقل از
        فعالیت و بدون شارژ دستی محاسبه می‌شود.
      </p>
      <a className="link link-primary" href="/admin/users?group=setup">
        بررسی همهٔ کاربران بدون دامنه
      </a>
      <h2 className="font-bold">صف بررسی همهٔ پروژه‌های فعال</h2>
      <p className="text-sm">
        {number(setup.length)} بدون دامنه · {number(attention.length)} نیازمند
        بررسی اتصال یا گزارش · دادهٔ سرچ کنسول پس از ۱۴ روز و رتبه پس از ۳۰ روز
        قدیمی محسوب می‌شود.
      </p>
      <div className="grid gap-3 md:grid-cols-2">
        {[...setup, ...attention].map((p) => (
          <article
            key={p.id}
            className="bg-base-100 border border-base-300 p-4 rounded-xl"
          >
            <strong>{p.domain || "بدون دامنه"}</strong> ·{" "}
            {data.workspaces.find((w) => w.id === p.organizationId)?.name}
            <HealthInfo h={p.health!} />
            <a
              href={
                "/admin/organizations/" +
                encodeURIComponent(p.organizationId) +
                "?tab=projects"
              }
              className="link link-primary text-sm"
            >
              بررسی پروندهٔ سازمان
            </a>
          </article>
        ))}
      </div>
    </section>
  );
}

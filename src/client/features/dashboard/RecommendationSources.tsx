import { disclosure } from "../projects/AutomationUI";
import { Link } from "@tanstack/react-router";
import type { PeriodicRecommendations } from "@/server/features/sam/periodicRecommendations";
const sourceLabels: Record<string, string> = {
  connected: "داده دریافت شد",
  empty: "داده‌ای ثبت نشده",
  limited: "داده برای مقایسه محدود است",
  unavailable: "موقتاً در دسترس نیست",
  not_connected: "متصل نشده",
  unchecked: "هنوز بررسی نشده",
  stale: "بیش از ۳۰ روز از ممیزی گذشته است",
  not_configured: "تنظیم نشده",
};

export function RecommendationSources({
  projectId,
  data,
}: {
  projectId: string;
  data: PeriodicRecommendations;
}) {
  return (
    <details className={disclosure}>
      <summary className="cursor-pointer text-sm font-medium">
        وضعیت منابع داده
      </summary>
      <div className="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {(
          [
            ["سرچ کنسول", data.sources.gsc],
            ["گوگل آنالیتیکس", data.sources.ga4],
            ["رتبهٔ کلمات", data.sources.rank],
            ["ممیزی فنی", data.sources.audit ?? "unchecked"],
          ] as const
        ).map(([label, status]) => (
          <div
            key={label}
            className="rounded-lg border border-base-300 bg-base-100 px-4 py-3"
          >
            <p className="text-sm font-medium">{label}</p>
            {label === "ممیزی فنی" && (
              <p className="mt-1 text-xs text-base-content/60">
                آخرین ممیزی کامل این پروژه در ۳۰ روز گذشته
              </p>
            )}
            {label === "گوگل آنالیتیکس" && (
              <p className="mt-1 text-xs text-base-content/60">
                نشست و نرخ رویداد کلیدی صفحات فرود ارگانیک در دو دورهٔ ۲۸ روزه
              </p>
            )}
            <p
              className={`mt-2 text-xs ${status === "connected" && data.updatedAt ? "text-success" : "text-base-content/60"}`}
            >
              {data.updatedAt
                ? (sourceLabels[status] ?? status)
                : "هنوز بررسی نشده"}
            </p>
          </div>
        ))}
      </div>
      <div className="mt-3 flex flex-wrap gap-4 text-sm">
        <Link
          to="/p/$projectId/settings/integrations"
          params={{ projectId }}
          className="link"
        >
          اتصال گوگل
        </Link>
        <Link
          to="/p/$projectId/rank-tracking"
          params={{ projectId }}
          className="link"
        >
          ردیابی رتبه
        </Link>
        <Link to="/p/$projectId/audit" params={{ projectId }} className="link">
          ممیزی سایت
        </Link>
      </div>
    </details>
  );
}

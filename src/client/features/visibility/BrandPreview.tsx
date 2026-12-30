import { ExternalUrlCell } from "@/client/components/table/url";
import type { visibilityProposal } from "@/serverFunctions/visibility";
import type { Data } from "./Profile";
import type { Profile } from "@/shared/visibility/profile";
export const fields = [
  ["name", "نام برند"],
  ["latin", "نام لاتین"],
  ["locale", "زبان"],
  ["market", "بازار هدف"],
  ["activity", "نوع فعالیت"],
  ["description", "توضیح مستند"],
  ["about", "نشانی درباره ما (اختیاری)"],
  ["contact", "نشانی تماس"],
  ["aliases", "نام‌های دیگر"],
  ["services", "خدمات"],
  ["regions", "مناطق فعالیت"],
  ["social", "پیوندهای عمومی تأییدشده"],
  ["competitors", "رقبا · نام | دامنه"],
  ["pages", "صفحات اولویت‌دار · نشانی | موضوع | سؤال | پاسخ قابل مشاهده"],
] as const;
export type Proposal = NonNullable<
  Awaited<ReturnType<typeof visibilityProposal>>
>["profile"];
export function BrandPreview({
  base,
  original,
  fresh,
  data,
  initial,
}: {
  base: Proposal | Profile;
  original: boolean;
  fresh?: Proposal;
  data: Data;
  initial: Partial<Record<(typeof fields)[number][0], string | string[]>>;
}) {
  const p = data.current?.profile;
  return (
    <div className="space-y-3">
      <dl className="grid gap-3 sm:grid-cols-2">
        {fields.slice(0, 11).map(([k, label]) => {
          const value = initial[k];
          if (
            !value?.length ||
            (k === "name" && p && fresh) ||
            (k === "latin" && value === base.name)
          )
            return null;
          const linked =
            (k === "about" || k === "contact") && typeof value === "string";
          return (
            <div
              key={k}
              className={
                ["description", "services", "aliases"].includes(k)
                  ? "sm:col-span-2"
                  : ""
              }
            >
              <dt className="text-xs text-base-content/65">
                {linked ? (k === "contact" ? "ارتباط" : "معرفی") : label}
              </dt>
              <dd>
                {linked ? (
                  <ExternalUrlCell
                    value={value}
                    label={k === "contact" ? "تماس با ما" : "دربارهٔ ما"}
                  />
                ) : Array.isArray(value) ? (
                  k === "services" ? (
                    <ul className="grid gap-x-4 gap-y-1 sm:grid-cols-2 mt-1 list-disc list-inside marker:text-primary">
                      {value.map((service, i) => (
                        <li key={i}>{service}</li>
                      ))}
                    </ul>
                  ) : (
                    value.join("، ")
                  )
                ) : (
                  <bdi>{value}</bdi>
                )}
              </dd>
            </div>
          );
        })}
      </dl>
      {!!base.social.length && (
        <div>
          شبکه‌های اجتماعی{" "}
          <div className="flex flex-wrap gap-x-3">
            {base.social.map((url) => (
              <ExternalUrlCell
                key={url}
                value={url}
                label={new URL(url).hostname}
              />
            ))}
          </div>
        </div>
      )}
      {initial.competitors && (
        <p>
          رقبا ·{" "}
          {(p?.competitors ?? data.suggestions)
            .map((x) => x.name || x.domain)
            .join("، ")}
        </p>
      )}
      <div>
        <h3 className="font-semibold">صفحات اولویت‌دار</h3>
        {!base.pages.length && (
          <p>صفحه‌ای با متن کافی برای پیشنهاد پیدا نشد.</p>
        )}
        {base.pages.map((x) => (
          <div key={x.url}>
            <ExternalUrlCell value={x.url} label={x.topic} />
            {x.question && (
              <p>
                {x.question} · {x.answer}
              </p>
            )}
          </div>
        ))}
      </div>
      {fresh && !original && (
        <div className="border-t border-base-300 pt-2">
          <div className="flex gap-x-3 flex-wrap items-center">
            <span>منابع سایت</span>
            {fresh.sources.map((x) => (
              <ExternalUrlCell key={x.url} value={x.url} label={x.title} />
            ))}
          </div>
          <p className="text-xs mt-2 text-base-content/65">
            {fresh.projectLabel &&
              "نام برند با نام پروژه و دامنه مطابقت دارد. "}
            {p
              ? "پیشنهاد از صفحات سایت، تنظیمات پروژه و اطلاعات تأییدشده تهیه شده است."
              : "پیشنهاد از صفحات سایت و تنظیمات پروژه تهیه شده است."}
          </p>
          {fresh.excluded > 0 && (
            <p className="text-xs mt-2">
              {fresh.excluded.toLocaleString("fa-IR")} صفحه به دلیل محتوای
              ناکافی، تکرار یا نبود دسترسی کنار گذاشته شد.
            </p>
          )}
          {p &&
            p.pages.some(
              (old) =>
                !fresh.pages.some(
                  (v) => new URL(v.url).href === new URL(old.url).href,
                ),
            ) && (
              <p className="text-warning">
                فهرست تازه همهٔ صفحات نسخهٔ قبل را ندارد. پیش از تأیید، فهرست دو
                نسخه را مقایسه کنید.
              </p>
            )}
        </div>
      )}
    </div>
  );
}

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { getSeoFixes, updateSeoFix } from "@/serverFunctions/seoFix";
import type { Fix } from "@/shared/seoFix";
const scanMessages: Record<string, string> = {
  outside: "نشانی باید متعلق به همین پروژه باشد.",
  clear: "چند تگ عنوان در سربرگ پیدا نشد.",
  uncertain: "عنوان‌ها به بررسی دستی نیاز دارند.",
  known: "برای این صفحه قبلاً اصلاح ثبت شده است.",
  added: "اصلاح عنوان به صف تأیید اضافه شد.",
};
const labels = {
  review: "منتظر تأیید",
  draft: "پیش‌نویس آماده",
  tracking: "در حال سنجش",
  complete: "سنجش کامل",
  stale: "نیاز به تحلیل تازه",
  dismissed: "کنار گذاشته شد",
};
const num = (n: number) =>
  n.toLocaleString("fa-IR", { maximumFractionDigits: 2 });
const date = (s: string) => new Date(s).toLocaleDateString("fa-IR");
type Action = {
  action: "approve" | "dismiss" | "check" | "sync" | "scan";
  page?: string;
  id: string;
};
function Comparison({ fix }: { fix: Fix }) {
  return (
    <>
      {fix.results.map(({ days, before, after }) => (
        <section key={days} className="rounded-xl bg-base-200 p-3">
          <h4 className="font-bold">
            سرچ کنسول · {num(days)} روز پیش و پس از تغییر
          </h4>
          <table className="w-full text-start text-sm">
            <thead>
              <tr>
                <th>شاخص</th>
                <th>قبل</th>
                <th>بعد</th>
              </tr>
            </thead>
            <tbody>
              {(
                [
                  ["clicks", "کلیک"],
                  ["impressions", "نمایش"],
                  ["ctr", "نرخ کلیک"],
                  ["position", "میانگین رتبه"],
                ] as const
              ).map(([field, label]) => (
                <tr className="text-center" key={field}>
                  <td>{label}</td>
                  {[before, after].map((row, i) => (
                    <td key={i}>
                      {field === "ctr"
                        ? num(row[field] * 100) + "٪"
                        : num(row[field])}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
          <p className="text-xs">
            تغییر کلیک‌ها {num(after.clicks - before.clicks)} · این مقایسه علت
            تغییر را ثابت نمی‌کند.
          </p>
        </section>
      ))}
    </>
  );
}
function Card({
  fix,
  manage,
  busy,
  run,
}: {
  fix: Fix;
  manage: boolean;
  busy: boolean;
  run: (input: Action) => void;
}) {
  const { state, id, rewrite } = fix;
  const review = state === "review";
  const pending = state === "draft" || state === "tracking";
  return (
    <article className="min-w-0 space-y-3 rounded-xl border border-base-300 p-3 sm:p-5">
      <header className="flex flex-wrap items-center justify-between gap-2">
        <span className="rounded-lg bg-primary/10 px-2 py-1 text-sm font-bold text-primary">
          {labels[state]}
        </span>
        <span className="text-xs">{date(fix.created)}</span>
      </header>
      <a
        href={fix.page}
        target="_blank"
        rel="noreferrer"
        className="font-bold text-primary underline"
      >
        {fix.originalTitle} ↗
      </a>
      {review ? (
        <>
          <p>{fix.evidence}</p>
          <p>{fix.reason}</p>
          {fix.titles && (
            <ol className="list-inside list-decimal">
              {fix.titles.map((title, i) => (
                <li key={i}>{title}</li>
              ))}
            </ol>
          )}
          {(fix.titles || fix.originalTitle !== fix.title) && (
            <div className="rounded-lg bg-base-200 p-3">
              <strong>عنوان پیشنهادی</strong>
              <p>{fix.title}</p>
            </div>
          )}
          {rewrite && (
            <div className="grid gap-3 md:grid-cols-2">
              <div>
                <strong>متن فعلی</strong>
                <p>{rewrite.original}</p>
              </div>
              <div className="rounded-lg bg-base-200 p-3">
                <strong>متن پیشنهادی</strong>
                <p>{rewrite.replacement}</p>
              </div>
            </div>
          )}
          <p className="text-sm">
            تأیید، اصلاح را فقط در SEO Machine ذخیره می‌کند. سایت تغییر نمی‌کند.
          </p>
        </>
      ) : (
        fix.draft && (
          <details open={state === "draft"}>
            <summary className="cursor-pointer font-bold">
              نسخهٔ تأییدشده {fix.approved && date(fix.approved)}
            </summary>
            <p className="my-2 select-all whitespace-pre-wrap rounded-lg bg-base-200 p-3">
              {fix.draft}
            </p>
            <a
              className="btn btn-outline btn-sm"
              download="seo-revision.txt"
              href={
                "data:text/plain;charset=utf-8," +
                encodeURIComponent(fix.page + "\n\n" + fix.draft)
              }
            >
              دریافت اصلاح
            </a>
          </details>
        )
      )}
      {state === "draft" && (
        <p>
          پس از اعمال در سایت، صفحه را بررسی کنید. بررسی خودکار هم روزانه انجام
          می‌شود.
        </p>
      )}
      {fix.verified && (
        <p>
          تغییر در {date(fix.verified)} دیده شد.{" "}
          {state === "tracking" &&
            "بازهٔ بعدی " +
              num([7, 14, 30][fix.results.length]) +
              " روزه است. آماده شدن آمار گوگل چند روز زمان می‌برد."}
        </p>
      )}
      <Comparison fix={fix} />
      {fix.note && <p role="status">{fix.note}</p>}
      {manage && (pending || review) && (
        <div className="flex flex-wrap gap-2">
          <button
            className="btn btn-primary"
            disabled={busy}
            onClick={() => run({ action: review ? "approve" : "check", id })}
          >
            {review ? "تأیید و ساخت پیش‌نویس" : "بررسی دوباره"}
          </button>
          <button
            disabled={busy}
            className="btn btn-ghost"
            onClick={() => run({ action: "dismiss", id })}
          >
            {review ? "رد پیشنهاد" : "توقف پیگیری"}
          </button>
        </div>
      )}
    </article>
  );
}
export function SeoFixes({ projectId }: { projectId: string }) {
  const client = useQueryClient();
  const key = ["seo-fixes", projectId];
  const query = useQuery({
    queryKey: key,
    queryFn: () => getSeoFixes({ data: { projectId } }),
  });
  const change = useMutation({
    mutationFn: (input: Action) =>
      updateSeoFix({ data: { projectId, ...input } }),
    onSettled: () => client.invalidateQueries({ queryKey: key }),
  });
  const data = query.data;
  if (!data)
    return query.isError ? (
      <button className="btn" onClick={() => void query.refetch()}>
        دریافت مجدد اصلاحات
      </button>
    ) : (
      <p role="status">در حال دریافت اصلاحات…</p>
    );
  const open = data.fixes.filter((x) =>
    ["review", "draft", "tracking"].includes(x.state),
  );
  const history = data.fixes.filter((x) => !open.includes(x));
  const card = (fix: Fix) => (
    <Card
      key={fix.id}
      fix={fix}
      manage={data.canManage}
      busy={change.isPending}
      run={change.mutate}
    />
  );
  return (
    <section
      className="mb-5 min-w-0 space-y-4 rounded-2xl border border-base-300 bg-base-100 p-3 text-sm leading-7 [overflow-wrap:anywhere] sm:p-5"
      dir="rtl"
    >
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-base sm:text-lg font-bold">اصلاحات و نتیجه‌ها</h2>
        <Link
          to="/p/$projectId/recommendations"
          params={{ projectId }}
          hash="seo-schedule"
          className="btn btn-sm btn-soft min-h-11 text-sm"
        >
          تحلیل هفتگی {data.enabled ? "فعال" : "خاموش"}
        </Link>
      </header>
      <div className="grid grid-cols-3 gap-1.5 text-center">
        {(["review", "draft", "tracking"] as const).map((state) => (
          <div
            key={state}
            className="rounded-xl bg-base-200/80 px-1 py-2.5 leading-5 text-xs"
          >
            <b className="block text-lg">
              {num(open.filter((x) => x.state === state).length)}
            </b>
            {labels[state]}
          </div>
        ))}
      </div>
      {data.canManage && (
        <details>
          <summary className="cursor-pointer border-y border-base-300 py-2.5 font-medium">
            بررسی چند عنوان در یک صفحه
          </summary>
          <form
            className="mt-2 flex flex-wrap gap-2"
            onSubmit={(event) => {
              event.preventDefault();
              change.mutate({
                action: "scan",
                id: "",
                page: event.currentTarget.querySelector("input")?.value.trim(),
              });
            }}
          >
            <input
              type="url"
              required
              name="page"
              maxLength={600}
              className="input min-w-0 flex-auto"
              aria-label="نشانی صفحهٔ همین سایت"
              placeholder="نشانی صفحهٔ همین سایت"
              dir="auto"
            />
            <button disabled={change.isPending} className="btn btn-outline">
              بررسی عنوان
            </button>
          </form>
        </details>
      )}
      {!change.isPending && change.data && (
        <p role="status">{scanMessages[change.data]}</p>
      )}
      {change.isPending ? (
        <p role="status">
          <span className="loading loading-spinner loading-sm" /> در حال بررسی…
        </p>
      ) : change.isError || change.data === "changed" ? (
        <p role="alert">عملیات انجام نشد. وضعیت تازه را بررسی کنید.</p>
      ) : change.data === "stale" ? (
        <p role="alert">
          صفحه تغییر کرده است. پیش‌نویس ساخته نشد. تحلیل را دوباره اجرا کنید.
        </p>
      ) : change.data === "offline" ? (
        <p role="alert">صفحه خوانده نشد. اصلاح ذخیره نشد.</p>
      ) : null}
      {open.length ? (
        open.map(card)
      ) : (
        <p>
          {change.isSuccess && ["synced", "empty"].includes(change.data)
            ? "در گزارش فعلی اصلاح قابل اجرا پیدا نشد."
            : "فعلاً اصلاحی در صف نیست."}{" "}
          گزارش پیشنهادها را برای انتخاب اقدام بعدی ببینید.
        </p>
      )}
      <div className="flex flex-wrap items-center gap-3">
        <Link
          to="/p/$projectId/recommendations"
          params={{ projectId }}
          hash="seo-proposals"
          className="btn btn-soft btn-primary min-h-11 max-sm:w-full"
        >
          تحلیل و پیشنهادها
        </Link>
        {data.canManage && (
          <button
            disabled={change.isPending}
            className="btn btn-outline btn-sm h-auto min-h-10"
            onClick={() => change.mutate({ action: "sync", id: "" })}
          >
            بررسی آخرین گزارش
          </button>
        )}
      </div>
      {history.length > 0 && (
        <details>
          <summary className="cursor-pointer">
            سوابق ({num(history.length)})
          </summary>
          {history.map(card)}
        </details>
      )}
    </section>
  );
}

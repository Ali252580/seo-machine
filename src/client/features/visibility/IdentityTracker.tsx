import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { ChevronDown, ScanSearch } from "lucide-react";
import {
  readIdentityHistory,
  checkIdentityPage,
} from "@/serverFunctions/visibility";
import { condition, type Check } from "@/shared/visibility/identity";
import { formatPersianDate } from "@/shared/format";
import { PageLink } from "./Recognition";

const names = {
  mismatch: "شناسه با الگوی پروژه متفاوت است",
  legacy: "مقدار شناسه در خزش قبلی ثبت نشده",
  invalid: "ساختار خوانده نشد",
  missing: "اطلاعات ساختاریافتهٔ برند پیدا نشد",
  valid: "شناسه، نام و دامنه مطابق‌اند",
  conflict: "نام یا دامنه با برند مطابقت ندارد",
  unknown: "دادهٔ قابل اتکا نداریم",
  noId: "شناسهٔ برند ثبت نشده",
};
const steps = {
  mismatch:
    "شناسهٔ برند و ارجاع‌های آن را در صفحه‌های سایت یکسان کنید. شناسهٔ متفاوت به‌تنهایی نشانهٔ خطا در گوگل نیست.",
  invalid: "کد JSON-LD صفحه را از نظر قالب و نشانی‌های نامعتبر بررسی کنید.",
  missing:
    "در صورت ارتباط صفحه با برند، اطلاعات Organization و شناسهٔ آن را در کد صفحه درج کنید.",
  noId: "برای برند در داده‌های ساختاریافته یک شناسهٔ ثابت تعریف کنید.",
  conflict:
    "نام قابل مشاهده و نشانی درج‌شده در اطلاعات ساختاریافته را با مشخصات تأییدشدهٔ برند تطبیق دهید.",
  legacy: "برای دیدن مقدار فعلی، همین صفحه را بررسی کنید.",
  unknown: "دسترسی خزنده را بررسی کنید و از همین صفحه نتیجهٔ تازه بگیرید.",
  valid: "",
};
const status = {
  fixed: "اصلاح شد",
  returned: "نیاز به بازبینی دوباره",
  pending: "نامشخص",
  ok: "مطابق",
  consistent: "شناسهٔ یکسان",
  open: "نیازمند بررسی",
};
const source = { crawl: "خزش", live: "بررسی مستقیم", audit: "ممیزی ذخیره‌شده" };
const date = (s: string) =>
  formatPersianDate(s, { dateStyle: "medium", timeStyle: "short" });
function Reading({ item }: { item: Check }) {
  const p = item.proof;
  return (
    <div className="min-w-0 space-y-1">
      <p className="text-xs text-base-content/75 leading-6">
        {source[item.source]} · {date(item.at)}
      </p>
      <p>
        {p?.schema?.issue === "visibility"
          ? "نام برند با همان املا در متن قابل‌مشاهده پیدا نشد."
          : names[condition(p)]}
      </p>
      {p?.ids?.map((s) => (
        <bdi
          key={s}
          dir="ltr"
          className="block select-all text-start text-sm [overflow-wrap:anywhere]"
        >
          {s}
        </bdi>
      ))}
      {p?.idConflict && !p.ids?.length && (
        <p className="text-xs leading-6">
          مقدار قابل نمایش در این بررسی ثبت نشده است.
        </p>
      )}
    </div>
  );
}
type Props = {
  projectId: string;
  profileId: string;
  id: string;
  manage: boolean;
  count: number;
  onChecked: () => void;
};
function Rows({ projectId, profileId, id, manage, onChecked }: Props) {
  const data = { projectId, profileId, id };
  const history = useQuery({
    queryKey: ["av", projectId, profileId, "identity", id],
    queryFn: () => readIdentityHistory({ data }),
    retry: false,
    staleTime: 0,
    gcTime: 0,
  });
  const scan = useMutation({
    mutationFn: (url: string) => checkIdentityPage({ data: { ...data, url } }),
    onSuccess: async () => {
      onChecked();
      await history.refetch();
    },
  });
  const [limit, more] = useState(4);
  const [filter, show] = useState("all");
  if (history.isError)
    return (
      <p role="alert">
        تاریخچه دریافت نشد.{" "}
        <button
          className="btn"
          type="button"
          onClick={() => void history.refetch()}
        >
          تلاش دوباره
        </button>
      </p>
    );
  if (history.isPending) return <p role="status">در حال دریافت تاریخچه…</p>;
  const rows = history.data;
  const filtered = rows.filter((x) => filter === "all" || filter === x.state);
  const done = rows.filter(
    (x) => x.state === "ok" || x.state === "fixed" || x.state === "consistent",
  ).length;
  return (
    <div className="pt-3 space-y-3">
      <div className="flex flex-wrap gap-2 items-center justify-between">
        <p role="status">
          {done.toLocaleString("fa")} از {rows.length.toLocaleString("fa")} صفحه
          با هویت سازگار
        </p>
        <select
          aria-label="وضعیت اصلاح هویت"
          className="select min-h-11 w-full sm:w-auto"
          value={filter}
          onChange={(e) => {
            show(e.target.value);
            more(4);
          }}
        >
          <option value="all">همهٔ صفحه‌ها</option>
          {Object.entries(status).map(([key, label]) => (
            <option key={key} value={key}>
              {label} ·{" "}
              {rows.filter((x) => x.state === key).length.toLocaleString("fa")}
            </option>
          ))}
        </select>
      </div>
      {manage && (
        <p className="text-xs leading-6 text-base-content/75">
          بررسی مستقیم، نتیجهٔ همین صفحه را در تاریخچه ذخیره می‌کند. گزارش قبلی
          تغییر نمی‌کند.
        </p>
      )}
      {filtered
        .slice(0, limit)
        .map(({ latest, timeline, state, sharedCount }) => {
          const url = latest.url;
          const selected = scan.variables === url;
          const detail = condition(latest.proof);
          return (
            <article
              className="space-y-2 border-t border-base-300 pt-3"
              key={url}
            >
              <div className="flex items-center gap-2 flex-wrap justify-between">
                <h3 className="font-bold min-w-0">
                  <PageLink url={url} />
                </h3>
                <strong
                  className={
                    state === "ok" ||
                    state === "fixed" ||
                    state === "consistent"
                      ? "text-success"
                      : "text-base-content"
                  }
                >
                  {status[state]}
                </strong>
              </div>
              <details>
                <summary className="cursor-pointer text-primary">
                  نشانی صفحه و جزئیات فنی
                </summary>
                <bdi dir="ltr" className="block select-all">
                  {url}
                </bdi>
                <p>الگوی شناسهٔ برند در SEO Machine</p>
                <bdi dir="ltr" className="block select-all">
                  {new URL(url).origin}/#organization
                </bdi>
              </details>
              <div className="grid gap-2 md:grid-cols-2">
                {timeline.slice(0, 2).map((c, i) => (
                  <div
                    key={c.at}
                    className="rounded-lg bg-base-200/60 p-3 min-w-0"
                  >
                    <strong>{i ? "بررسی قبل" : "آخرین وضعیت"}</strong>
                    <Reading item={c} />
                  </div>
                ))}
              </div>
              {sharedCount > 1 && detail === "mismatch" ? (
                <>
                  <p>
                    این شناسه در {sharedCount.toLocaleString("fa")} صفحه یکسان
                    است. تفاوت با الگوی پیش‌فرض به‌تنهایی نیاز به اصلاح ندارد.
                  </p>
                  {latest.proof?.identity === "conflict" && (
                    <p>
                      {latest.proof.schema?.issue === "visibility"
                        ? "املای نام برند را در متن صفحه با نام ثبت‌شده در اسکیما یکسان کنید."
                        : steps.conflict}
                    </p>
                  )}
                  {latest.proof?.identity === "invalid" && (
                    <p>{steps.invalid}</p>
                  )}
                </>
              ) : (
                steps[detail] && <p>{steps[detail]}</p>
              )}
              <div className="flex flex-wrap gap-2 items-start">
                {manage && url.startsWith("https://") && (
                  <button
                    type="button"
                    className="btn btn-outline min-h-11"
                    disabled={scan.isPending}
                    onClick={() => {
                      show("all");
                      more(
                        rows.length > limit
                          ? Math.max(
                              limit,
                              rows.findIndex((r) => r.latest.url === url) + 1,
                            )
                          : limit,
                      );
                      scan.mutate(url);
                    }}
                  >
                    {selected && scan.isPending
                      ? "در حال بررسی…"
                      : "بررسی مستقیم صفحه"}
                  </button>
                )}
                {timeline.length > 2 && (
                  <details className="min-w-0 grow">
                    <summary className="cursor-pointer text-primary">
                      سوابق قبلی · {(timeline.length - 2).toLocaleString("fa")}
                    </summary>
                    {timeline.slice(2).map((item) => (
                      <Reading item={item} key={item.at} />
                    ))}
                  </details>
                )}
              </div>
              {selected && scan.isSuccess && !history.isError && (
                <p role="status">
                  {scan.data.cached
                    ? "نتیجهٔ کمتر از ۳۰ ثانیه پیش نمایش داده شد."
                    : "بررسی صفحه ذخیره شد."}
                </p>
              )}
              {selected && scan.isError && (
                <p role="alert">
                  بررسی مستقیم ممکن نشد. دسترسی خزنده و نشانی صفحه را بررسی
                  کنید. نتیجهٔ قبلی حفظ شد.
                </p>
              )}
            </article>
          );
        })}
      {filtered.length > limit && (
        <button
          type="button"
          className="btn btn-outline w-full"
          onClick={() => more(limit + 4)}
        >
          نمایش بیشتر · {(filtered.length - limit).toLocaleString("fa")} صفحه
          باقی مانده
        </button>
      )}
      {!filtered.length && (
        <p role="status">صفحه‌ای با این وضعیت وجود ندارد.</p>
      )}
    </div>
  );
}
export function IdentityTracker(props: Props) {
  const [open, toggle] = useState(false);
  return (
    <section className="rounded-2xl bg-base-100 border border-base-300 p-3 sm:p-4">
      <h2>
        <button
          className="flex w-full text-start items-center gap-2 font-bold text-base cursor-pointer"
          type="button"
          aria-expanded={open}
          onClick={() => toggle(!open)}
        >
          <ScanSearch size={19} className="text-primary shrink-0" aria-hidden />
          پیگیری اصلاح هویت برند
          <ChevronDown
            size={18}
            className={"ms-auto shrink-0 " + (open ? "rotate-180" : "")}
            aria-hidden
          />
        </button>
      </h2>
      {props.count > 0 && (
        <p className="text-xs leading-6 text-base-content/75">
          در ممیزی انتخابی، شناسهٔ برند در {props.count.toLocaleString("fa")}{" "}
          صفحه با الگوی پروژه متفاوت بود.
        </p>
      )}
      {open && <Rows {...props} />}
    </section>
  );
}

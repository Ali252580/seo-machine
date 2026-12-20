import type { ContentCluster } from "@/shared/contentClusters";
import type { getPillarSuggestions } from "@/serverFunctions/keywordPillar";
import { ExternalUrlCell } from "@/client/components/table/url";
type Report = NonNullable<Awaited<ReturnType<typeof getPillarSuggestions>>>;
export type Insight = Report["choices"][number]["insight"];
const num = (n: number) =>
  n.toLocaleString("fa-IR", { maximumFractionDigits: 2 });
const pct = (n: number) => num(100 * n) + "٪";
const date = (v: string) =>
  new Date(v + "T00:00:00Z").toLocaleDateString("fa-IR", { timeZone: "UTC" });
export function ProposalSources({
  data,
}: {
  data: NonNullable<Awaited<ReturnType<typeof getPillarSuggestions>>>;
}) {
  const { status, source } = data;
  return (
    <span>
      {data.inspected?.length?.toLocaleString("fa-IR")} صفحهٔ بررسی‌شده ·{" "}
      {status === "connected"
        ? "سرچ کنسول · جست‌وجوی وب، سه ماه اخیر"
        : status === "mismatch"
          ? "دامنهٔ سرچ کنسول با این پروژه یکسان نیست. از داده‌های آن استفاده نشد."
          : status === "disconnected"
            ? "سرچ کنسول متصل نیست. بررسی براساس صفحات سایت انجام شد."
            : "آمار سرچ کنسول در دسترس نبود. فقط صفحات سایت بررسی شدند."}
      {source === "links" && " · بررسی لینک‌های داخلی سایت"}
      {source === "xml" && " · نقشهٔ عمومی سایت"}
      {source === "gsc" && " · نقشهٔ ثبت‌شده در سرچ کنسول"}
      {source !== "gsc" && !!data.registered && (
        <span className="block">
          نقشه در سرچ کنسول ثبت شده، اما فهرست صفحات از آن دریافت نشد.
        </span>
      )}
      {data.registered === null && status !== "disconnected" && (
        <span className="block">دریافت فهرست نقشه‌ها از گوگل کامل نشد.</span>
      )}
      {source === "none" && " · بررسی محدود به داده‌های موجود پروژه"}
    </span>
  );
}
function stats(row: NonNullable<Insight["total"]>) {
  return (
    num(row.clicks) +
    " کلیک از " +
    num(row.impressions) +
    " نمایش · نرخ کلیک " +
    pct(row.ctr) +
    " · میانگین رتبه " +
    num(row.position)
  );
}
export function SearchReview({ data }: { data: Report }) {
  if (data.status !== "connected" || !data.search) return null;
  const {
    range,
    periods,
    termCount,
    pageCount,
    conflicts,
    capped,
    exactAvailable,
    relatedAvailable,
    pagesAvailable,
    monthlyAvailable,
  } = data.search;
  const missing = [
    !exactAvailable && "عبارت دقیق",
    !relatedAvailable && "عبارت‌های مرتبط",
    !pagesAvailable && "کل صفحات",
    !monthlyAvailable && "مقایسهٔ ماهانه",
  ].filter(Boolean);
  return (
    <section className="space-y-2 text-sm">
      <p>
        از {date(range.startDate)} تا {date(range.endDate)}
        {(exactAvailable || relatedAvailable) &&
          " · " +
            num(termCount) +
            " عبارت موضوع در " +
            num(pageCount) +
            " نشانی"}
      </p>
      {!!missing.length && (
        <p role="status">برای {missing.join("، ")} گزارشی دریافت نشد.</p>
      )}
      {capped && (
        <p>
          یک یا چند گزارش به سقف ردیف‌ها رسید. آمار بر پایهٔ ردیف‌های دریافتی
          است.
        </p>
      )}
      {monthlyAvailable && (
        <p className="text-xs text-base-content/70">
          مقایسهٔ ماهانه از {date(periods.previous.startDate)} تا{" "}
          {date(periods.previous.endDate)} با {date(periods.current.startDate)}{" "}
          تا {date(periods.current.endDate)}
        </p>
      )}
      {!!conflicts.length && (
        <details className="rounded-lg border border-warning/60 p-3">
          <summary className="cursor-pointer font-semibold">
            بررسی احتمال رقابت داخلی · {num(conflicts.length)} عبارت
          </summary>
          <p>
            این صفحات برای یک عبارت دیده شده‌اند. ابتدا هدف هر صفحه را مقایسه
            کنید. اگر هدف مشترک است، یک مقصد اصلی برای لینک‌های داخلی انتخاب
            کنید.
          </p>
          {conflicts.map((c) => (
            <div key={c.term} className="border-t border-base-300 mt-2 py-2">
              <strong>{c.term}</strong>
              {c.pages.map((p) => (
                <div className="min-w-0" key={p.url}>
                  <ExternalUrlCell
                    value={p.url}
                    label={p.title}
                    className="inline-flex max-w-full link link-primary"
                  />{" "}
                  · {stats(p.stats)}
                </div>
              ))}
            </div>
          ))}
        </details>
      )}
    </section>
  );
}

function MonthChange({ change }: { change: NonNullable<Insight["change"]> }) {
  const { previous, current, clicksPerDay, impressionsPerDay, positionGain } =
    change;
  return (
    <div className="border-t border-base-300 pt-2">
      <p className="font-semibold">عبارت‌های موضوع در دو ماه کامل</p>
      <p>ماه قبل‌تر · {stats(previous)}</p>
      <p>ماه اخیر · {stats(current)}</p>
      <p>
        تغییر میانگین روزانه · <bdi dir="ltr">{num(clicksPerDay)}</bdi> کلیک و{" "}
        <bdi dir="ltr">{num(impressionsPerDay)}</bdi> نمایش
      </p>
      <p>
        {Math.abs(positionGain) < 0.01
          ? "میانگین رتبه ثابت مانده است."
          : (positionGain > 0
              ? "بهبود رتبه به اندازهٔ "
              : "افت رتبه به اندازهٔ ") +
            num(Math.abs(positionGain)) +
            " جایگاه"}
      </p>
    </div>
  );
}
export function SavedPageEvidence({
  pages,
  choice,
}: {
  pages: ContentCluster["pages"];
  choice: Report["choices"][number];
}) {
  if (!pages.length) return <p>این پیلار ثبت شده و هنوز پشتیبان ندارد.</p>;
  return (
    <details className="text-sm mt-2">
      <summary className="cursor-pointer">
        آمار {num(pages.length)} صفحهٔ پشتیبان موجود · این صفحات حفظ می‌شوند
      </summary>
      <ul className="divide-y divide-base-300">
        {pages.map((page) => {
          const info =
            choice.saved?.find((s) => s.url === page.url)?.insight ??
            choice.members.find((s) => s.page.url === page.url)?.insight;
          return (
            <li key={page.url} className="py-2">
              <ExternalUrlCell
                value={page.url}
                label={page.title}
                className="inline-flex max-w-full link link-primary"
              />
              {info && (info.total || info.topic || info.change) ? (
                <PageEvidence info={info} />
              ) : (
                <p className="text-xs">
                  در این گزارش آماری برای این صفحه نداریم.
                </p>
              )}
            </li>
          );
        })}
      </ul>
    </details>
  );
}
export function PageEvidence({ info }: { info?: Insight | null }) {
  if (!info || (!info.topic && !info.total && !info.change)) return null;
  const { topic, total, phrases, benchmark, action, change } = info;
  return (
    <div className="mt-1 min-w-0 text-xs leading-6 [overflow-wrap:anywhere]">
      {info.review && (
        <p className="font-semibold">
          پیش از تأیید، احتمال رقابت داخلی این صفحه را بررسی کنید.
        </p>
      )}
      {action.declining && (
        <p>
          کلیک روزانه افت کرده است. تغییر رتبه و نمایش را با ماه قبل مقایسه
          کنید.
        </p>
      )}
      {action.lowCtr && (
        <p>
          نرخ کلیک پایین‌تر از صفحات هم‌رتبهٔ سایت است. عنوان و توضیح نتیجه را
          بازبینی کنید.
        </p>
      )}
      {action.focus ? (
        <p>
          فرصت بهبود «{action.focus.term}» · {num(action.focus.impressions)}{" "}
          نمایش با میانگین رتبهٔ {num(action.focus.position)}. پاسخ صفحه و
          لینک‌های داخلی را بررسی کنید.
        </p>
      ) : (
        action.pageInReach && (
          <p>
            صفحه در میانگین رتبهٔ ۴ تا ۲۰ است. پوشش موضوع و لینک‌های ورودی را
            بررسی کنید.
          </p>
        )
      )}
      <details>
        <summary className="cursor-pointer font-semibold text-primary">
          آمار سرچ کنسول{" "}
          {topic ? "· " + num(info.termCount) + " عبارت موضوع" : "· کل صفحه"}
        </summary>
        {topic && <p>عبارت‌های موضوع در گزارش · {stats(topic)}</p>}
        {phrases.map((p) => (
          <p key={p.term}>
            «{p.term}» · {stats(p)}
          </p>
        ))}
        {total && <p>کل صفحه، همهٔ عبارت‌ها · {stats(total)}</p>}
        {benchmark && (
          <p>
            نرخ کلیک مرجع · {pct(benchmark.ctr)} برای {num(benchmark.peers)}{" "}
            صفحهٔ دیگر همین سایت در محدودهٔ رتبهٔ مشابه
          </p>
        )}
        {change ? (
          <MonthChange change={change} />
        ) : (
          <p>دادهٔ کافی برای مقایسهٔ دو ماه این صفحه وجود ندارد.</p>
        )}
      </details>
    </div>
  );
}

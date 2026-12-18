import { contentTopicSearch } from "../content/contentWorkspaceData";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { ChevronDown, Users } from "lucide-react";
import { getProjectContext } from "@/serverFunctions/projectContext";
import { getMonthlyCompetition } from "@/serverFunctions/rank-tracking";
import { projectContextQueryKey } from "@/client/features/projects/project-context/shared";
import { CompetitorsSection } from "@/client/features/projects/project-context/CompetitorsSection";
import { formatPersianDate } from "@/shared/format";

type Props = { projectId: string; configId?: string; lastRun?: string | null };
type Row = Awaited<ReturnType<typeof getMonthlyCompetition>>["rows"][number];
const num = (n?: number | null) =>
  n?.toLocaleString("fa-IR", { maximumFractionDigits: 1 }) ?? "—";

export function CompetitionPanel({ projectId, configId, lastRun }: Props) {
  const [open, setOpen] = useState(false);
  const context = useQuery({
    queryKey: projectContextQueryKey(projectId),
    queryFn: () => getProjectContext({ data: { projectId } }),
    enabled: open,
  });
  const competitors = context.data?.competitors ?? [];
  const identity = competitors.map((c) => c.domain).join(",");
  return (
    <section className="shrink-0 border-t border-base-200">
      <button
        type="button"
        className="flex items-center gap-2 w-full px-4 py-3 text-sm font-medium text-primary"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        <Users className="size-4" />
        {configId ? "رقبا و گزارش ماهانه" : "افزودن و مدیریت رقبا"}
        <ChevronDown
          className={"ms-auto size-4 " + (open ? "rotate-180" : "")}
        />
      </button>
      {open && (
        <div className="max-h-[60dvh] overflow-y-auto space-y-3 px-4 pb-4">
          {context.isPending ? (
            <p role="status">در حال دریافت رقبا…</p>
          ) : context.isError ? (
            <button
              className="btn btn-sm"
              onClick={() => void context.refetch()}
            >
              دریافت دوبارهٔ رقبا
            </button>
          ) : (
            <>
              <CompetitorsSection
                projectId={projectId}
                competitors={competitors}
              />
              {configId && competitors.length > 0 && (
                <Monthly
                  key={configId + identity}
                  projectId={projectId}
                  configId={configId}
                  lastRun={lastRun}
                  identity={identity}
                />
              )}
            </>
          )}
        </div>
      )}
    </section>
  );
}

function Monthly({
  projectId,
  configId,
  lastRun,
  identity,
}: Props & { configId: string; identity: string }) {
  const [offset, setOffset] = useState(0);
  const [domain, setDomain] = useState("");
  const [onlyAhead, setOnlyAhead] = useState(false);
  const [page, setPage] = useState(0);
  const data = { projectId, configId, offset, domain, onlyAhead, page };
  const query = useQuery({
    queryKey: ["rank-competition", data, lastRun, identity],
    queryFn: () => getMonthlyCompetition({ data }),
    staleTime: 60000,
  });
  const report = query.data;
  return (
    <div className="space-y-3 text-sm">
      <div className="flex flex-wrap gap-2 items-center">
        <select
          aria-label="ماه گزارش"
          className="select select-sm select-bordered"
          value={offset}
          onChange={(e) => {
            setOffset(Number(e.target.value));
            setPage(0);
          }}
        >
          {Array.from({ length: 12 }, (_, i) => (
            <option key={i} value={i}>
              {i === 0
                ? "ماه جاری"
                : i === 1
                  ? "ماه گذشته"
                  : num(i) + " ماه قبل"}
            </option>
          ))}
        </select>
        <select
          aria-label="انتخاب رقیب"
          className="select select-sm select-bordered max-w-full"
          value={domain}
          onChange={(e) => {
            setDomain(e.target.value);
            setPage(0);
          }}
        >
          <option value="">همهٔ رقبا</option>
          {identity.split(",").map((d) => (
            <option value={d} key={d}>
              {d}
            </option>
          ))}
        </select>
        <label className="flex items-center gap-1">
          <input
            type="checkbox"
            className="checkbox checkbox-sm"
            checked={onlyAhead}
            onChange={(e) => {
              setOnlyAhead(e.target.checked);
              setPage(0);
            }}
          />
          فقط رقبای بالاتر
        </label>
      </div>
      {query.isPending ? (
        <p role="status">در حال مقایسه…</p>
      ) : !report ? (
        <button className="btn btn-sm" onClick={() => void query.refetch()}>
          تلاش دوباره برای مقایسه
        </button>
      ) : (
        <>
          <div className="rounded-xl bg-base-200/50 p-3 space-y-1">
            <h3 className="font-semibold">
              {report.month} در مقایسه با {report.priorMonth}
            </h3>
            {report.total > 0 && (
              <p>
                در کل گزارش، رقبا در {num(report.ahead)} مورد بالاترند و در{" "}
                {num(report.passed)} مورد از شما جلو افتاده‌اند.
              </p>
            )}
            <p className="text-xs text-base-content/70">
              آخرین بررسی هر ماه برای هر کلمه، رقیب و دستگاه. خط تیره یعنی رتبهٔ
              عددی در نتایج دریافتی نداریم.
            </p>
          </div>
          {!report.total && (
            <p className="text-base-content/70">
              {domain || onlyAhead
                ? "با این فیلتر موردی پیدا نشد."
                : "هنوز صفحه‌ای از این رقبا در نتایج ذخیره‌شدهٔ این دو ماه ندیدیم. مقایسه از بررسی‌های جدید شروع می‌شود."}
            </p>
          )}
          {report.total > 0 &&
            report.gsc !== "connected" &&
            report.gsc !== "not_applicable" && (
              <p className="text-xs">
                برای این دامنه و ماه، دادهٔ منطبق سرچ کنسول ایران در دسترس نیست.
              </p>
            )}
          <div className="grid gap-3 lg:grid-cols-2">
            {report.rows.map((row, i) => (
              <Rival key={i} row={row} projectId={projectId} />
            ))}
          </div>
          {report.total > 20 && (
            <div className="flex justify-between items-center">
              <button
                className="btn btn-sm"
                disabled={!page}
                onClick={() => setPage(page - 1)}
              >
                قبلی
              </button>
              {num(page + 1)} از {num(Math.ceil(report.total / 20))}
              <button
                className="btn btn-sm"
                disabled={(page + 1) * 20 >= report.total}
                onClick={() => setPage(page + 1)}
              >
                بعدی
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}

function Rival({ row: r, projectId }: { row: Row; projectId: string }) {
  const search = r.search;
  return (
    <article className="min-w-0 rounded-xl border border-base-300 p-3 space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <strong className="break-words">{r.keyword}</strong>
        <span className="text-xs text-base-content/70">
          {r.device === "mobile" ? "موبایل" : "دسکتاپ"}
        </span>
        {r.ahead && (
          <span className="badge badge-warning badge-sm">
            {r.overtook ? "رقیب جلو افتاد" : "رقیب بالاتر است"}
          </span>
        )}
      </div>
      <div className="grid grid-cols-[minmax(0,1fr)_auto_auto] gap-x-4 gap-y-1 text-xs tabular-nums">
        <span>دامنه</span>
        <span>ماه قبل</span>
        <span>ماه گزارش</span>
        <b>سایت شما</b>
        <span>{num(r.priorOwn)}</span>
        <b>{num(r.own)}</b>
        <bdi dir="ltr" className="truncate">
          {r.domain}
        </bdi>
        <span>{num(r.old?.position)}</span>
        <b>{num(r.hit?.position)}</b>
      </div>
      {r.hit && (
        <a
          className="block truncate text-primary"
          href={r.hit.url}
          target="_blank"
          rel="noopener noreferrer"
        >
          {r.hit.title || r.domain} ↗
        </a>
      )}
      {search && (
        <p className="text-xs">
          سرچ کنسول ایران · {num(search.clicks)} کلیک، {num(search.impressions)}{" "}
          نمایش، میانگین جایگاه {num(search.position)}
        </p>
      )}
      <details className="text-xs leading-6">
        <summary className="cursor-pointer font-medium">
          شواهد و اقدام پیشنهادی
        </summary>
        <p>
          {r.source} · {formatPersianDate(r.checkedAt)}
          {r.priorAt
            ? " در مقایسه با " + formatPersianDate(r.priorAt)
            : " · بدون مبنای مقایسهٔ ماه قبل"}
        </p>
        {r.old && (
          <a
            className="block truncate text-primary"
            href={r.old.url}
            target="_blank"
            rel="noopener noreferrer"
          >
            صفحهٔ قبلی رقیب · {r.old.title || r.domain} ↗
          </a>
        )}
        {r.signals.map((s) => (
          <p key={s}>{s}</p>
        ))}
        <p>
          {r.ahead
            ? search && search.impressions > 0 && search.clicks === 0
              ? "عنوان و توضیح صفحه را با قصد جست‌وجو تطبیق دهید و نرخ کلیک را دوباره بسنجید."
              : "پاسخ ابتدای صفحه و زیرعنوان‌ها را با صفحهٔ رقیب مقایسه کنید. پاسخ‌های ناقص را با شواهد خودتان کامل کنید."
            : "پیش از تغییر محتوا، روند این کلمه را در بررسی بعدی کنترل کنید."}
        </p>
        <p>
          برای بررسی نقش لینک‌ها، تاریخ اولین مشاهدهٔ لینک را با زمان تغییر رتبه
          مقایسه کنید. افزایش لینک به‌تنهایی رپورتاژ یا علت رشد را اثبات
          نمی‌کند.
        </p>
        {r.hit && (
          <Link
            className="text-primary"
            to="/p/$projectId/backlinks"
            params={{ projectId }}
            search={{ target: r.hit.url, scope: "exact_url", tab: "backlinks" }}
          >
            بررسی لینک‌های ورودی صفحهٔ رقیب
          </Link>
        )}
      </details>
      <Link
        className="btn btn-outline btn-sm"
        to="/p/$projectId/content"
        params={{ projectId }}
        search={contentTopicSearch(r.keyword, r.ownUrl)}
      >
        {r.ownUrl ? "بهبود صفحهٔ خودم" : "بررسی فرصت محتوا"}
      </Link>
    </article>
  );
}

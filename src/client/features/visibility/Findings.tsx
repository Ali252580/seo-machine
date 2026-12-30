import { PageLink, pageLabel } from "./Recognition";
import { useState, type ReactNode } from "react";
import type { Report } from "@/server/features/visibility/audits";
import { catalog, agents } from "@/shared/visibility/catalog";
import { guidance, states, severity } from "@/shared/visibility/messages";
import { formatPersianDate } from "@/shared/format";
type Row = Report["runs"][number]["rows"][number];
const num = (n: number | null) =>
  n === null ? "—" : n.toLocaleString("fa-IR", { maximumFractionDigits: 1 });
const purpose = {
  search: "جست‌وجو",
  training: "آموزش",
  user: "درخواست کاربر",
  control: "کنترل استفاده از محتوا",
};
export function Cards({
  report,
  onSelect,
}: {
  report?: Report;
  onSelect?: (agent: string) => void;
}) {
  if (!report)
    return <p>دسترسی خزنده‌ها بررسی نشده است. ثبت مستقیم در دسترس نیست.</p>;
  return (
    <section className="space-y-2">
      <h2 className="text-lg font-bold">دسترسی سرویس‌های جست‌وجو</h2>
      <p className="text-sm text-base-content/70">
        مجوز خواندن صفحات طبق robots.txt و امتیاز آمادگی از ۱۰۰
      </p>
      <div className="divide-y divide-base-300 border border-base-300 rounded-xl bg-base-100">
        {catalog
          .filter((item) => item.localAudit)
          .map((item) => {
            const { agent, surface } = item;
            const run = report.runs.find((r) => r.agent === agent);
            const access = report.access[agent];
            const all = catalog.filter((i) => i.surface === surface);
            return (
              <article className="p-3 sm:px-5" key={agent}>
                <div className="grid items-center grid-cols-[minmax(0,1fr)_auto] sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_7rem_8rem] gap-x-3 gap-y-1">
                  <div>
                    <h3 className="font-bold text-base">
                      <bdi>{surface}</bdi>
                    </h3>
                    <span className="text-xs text-base-content/70">
                      {run?.critical
                        ? "مانع بحرانی"
                        : access?.blocked
                          ? "دسترسی محدود"
                          : !access?.allowed || access.unknown
                            ? "دسترسی نامشخص"
                            : "دسترسی مجاز"}
                    </span>
                  </div>
                  <div className="row-start-2 col-span-2 sm:row-auto sm:col-span-1">
                    {access && (
                      <>
                        <div
                          className="flex h-2 rounded-full bg-base-300 overflow-hidden"
                          aria-hidden="true"
                        >
                          <div
                            className="bg-emerald-600"
                            style={{
                              width:
                                (100 * access.allowed) /
                                  Math.max(1, report.urls.length) +
                                "%",
                            }}
                          />
                          <div
                            className="bg-amber-500"
                            style={{
                              width:
                                (100 * access.blocked) /
                                  Math.max(1, report.urls.length) +
                                "%",
                            }}
                          />
                        </div>
                        <p className="text-xs pt-1.5">
                          {num(access.allowed)} مجاز · {num(access.blocked)}{" "}
                          مسدود · {num(access.unknown)} نامشخص
                        </p>
                      </>
                    )}
                  </div>
                  <div className="text-end sm:text-center text-xs">
                    {run?.score == null ? (
                      "امتیاز نامشخص"
                    ) : (
                      <>
                        امتیاز{" "}
                        <strong className="text-xl">{num(run.score)}</strong>
                      </>
                    )}
                  </div>
                  <button
                    type="button"
                    className="btn btn-ghost text-primary whitespace-nowrap px-2 col-span-2 sm:col-span-1"
                    aria-label={"گزارش " + surface}
                    disabled={!onSelect}
                    onClick={() => onSelect?.(agent)}
                  >
                    گزارش سرویس ←
                  </button>
                </div>
                <details className="text-xs">
                  <summary className="cursor-pointer text-base-content/70">
                    جزئیات خزنده‌ها و پوشش بررسی
                  </summary>
                  <p>
                    پوشش بررسی {num(run?.coverage ?? null)}
                    {run?.coverage != null ? "٪" : ""}
                  </p>
                  {all.map((i) => {
                    const x = report.access[i.agent];
                    return (
                      <p className="leading-7" key={i.agent}>
                        {purpose[i.purpose]} ·{" "}
                        <a
                          className="link"
                          href={i.docs_url}
                          target="_blank"
                          rel="noreferrer"
                        >
                          <bdi>{i.agent}</bdi>
                        </a>
                        {x &&
                          " · مجاز " +
                            num(x.allowed) +
                            "، مسدود " +
                            num(x.blocked) +
                            "، نامشخص " +
                            num(x.unknown)}
                      </p>
                    );
                  })}
                  {surface === "Google AI Overviews" && (
                    <p>محدودیت نمایش خلاصه در {num(report.snippet)} صفحه</p>
                  )}
                </details>
              </article>
            );
          })}
      </div>
      {catalog
        .filter((x) => x.purpose === "control")
        .map((i) => {
          const a = report.access[i.agent];
          return (
            <details key={i.agent}>
              <summary className="cursor-pointer">
                کنترل استفاده از محتوا در <bdi>{i.surface}</bdi> · بدون امتیاز
                جست‌وجو
              </summary>
              <a
                className="link link-primary"
                href={i.docs_url}
                target="_blank"
                rel="noreferrer"
              >
                <bdi>{i.agent}</bdi>
              </a>
              {a &&
                " · مجاز " +
                  num(a.allowed) +
                  "، مسدود " +
                  num(a.blocked) +
                  "، نامشخص " +
                  num(a.unknown)}
            </details>
          );
        })}
    </section>
  );
}
export function Evidence({
  row,
  at,
  action,
}: {
  row: Row;
  at: string;
  action?: boolean;
}) {
  const [title, effect, fix, owner] = guidance[row.rule - 1];
  return (
    <details className="rounded-lg border border-base-300 p-3 break-words">
      <summary className="cursor-pointer">
        {action
          ? "مشاهده راه رفع · "
          : title + " · " + states[row.state] + " · "}
        {severity[row.severity]} ·{" "}
        <bdi className="inline-block max-w-48 truncate align-middle">
          {pageLabel(row.url)}
        </bdi>
      </summary>
      <div className="space-y-1 pt-2">
        <PageLink url={row.url} /> · <bdi>R{row.rule}</bdi>
        <p>
          شاهد · <bdi>{row.evidence}</bdi>
        </p>
        {row.state === "fail" && (
          <>
            <p>اثر · {effect}</p>
            <p>راه رفع · {fix}</p>
          </>
        )}
        {row.state === "unknown" && (
          <p>یک ممیزی فنی تازه با پروفایل تأییدشده لازم است.</p>
        )}
        <p>
          مسئول پیشنهادی · {owner} · {formatPersianDate(at)}
        </p>
      </div>
    </details>
  );
}
import { filterRows, type Filters } from "@/shared/visibility/filters";
export function Findings({
  report,
  download,
  initialAgent,
}: {
  initialAgent?: string;
  report: Report;
  download?: (filters: Filters) => ReactNode;
}) {
  const [f, set] = useState<Filters>({
    agent: initialAgent ?? agents[0],
    state: "",
    level: "",
    path: "",
  });
  const [limit, more] = useState(25);
  function change(x: Partial<Filters>) {
    set({ ...f, ...x });
    more(25);
  }
  const rows = filterRows(report, f);
  const run = report.runs.find((x) => x.agent === f.agent);
  return (
    <section className="space-y-3">
      <h2
        id="visibility-results"
        tabIndex={-1}
        className="font-bold text-lg scroll-mt-6"
      >
        یافته‌های فنی ·{" "}
        <bdi>{catalog.find((x) => x.agent === f.agent)?.surface}</bdi>
      </h2>
      <div className="flex flex-wrap gap-2 [&_select]:max-w-full [&_input]:max-w-full">
        <select
          className="select w-auto"
          dir="ltr"
          aria-label="عامل"
          value={f.agent}
          onChange={(e) => change({ agent: e.target.value })}
        >
          {agents.map((a) => (
            <option key={a}>{a}</option>
          ))}
        </select>
        <select
          aria-label="شدت"
          className="select w-auto"
          value={f.level}
          onChange={(e) => change({ level: e.target.value })}
        >
          <option value="">همهٔ شدت‌ها</option>
          {Object.entries(severity).map(([v, n]) => (
            <option key={v} value={v}>
              {n}
            </option>
          ))}
        </select>
        <select
          aria-label="وضعیت"
          className="select w-auto"
          value={f.state}
          onChange={(e) => change({ state: e.target.value })}
        >
          <option value="">همهٔ وضعیت‌ها</option>
          {Object.entries(states).map(([v, n]) => (
            <option key={v} value={v}>
              {n}
            </option>
          ))}
        </select>
        <input
          dir="ltr"
          aria-label="مسیر"
          className="input w-auto"
          placeholder="جست‌وجو در نشانی صفحه"
          value={f.path}
          onChange={(e) => change({ path: e.target.value })}
        />
        {download?.(f)}
      </div>
      {run && (
        <p>
          {rows.length
            ? num(rows.length) + " یافته"
            : "نتیجه‌ای با این فیلترها پیدا نشد."}{" "}
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => change({ path: "", level: "", state: "" })}
          >
            پاک کردن فیلترها
          </button>
        </p>
      )}
      {rows.slice(0, limit).map((row) => (
        <Evidence key={row.url + row.rule} row={row} at={report.at} />
      ))}
      {rows.length > limit && (
        <button className="btn" onClick={() => more(limit + 25)}>
          نمایش بیشتر
        </button>
      )}
    </section>
  );
}

export function Barrier({ report }: { report: Report }) {
  const rows = report.runs.flatMap((r) =>
    r.rows.map((row) => ({ row, agent: r.agent })),
  );
  const issue =
    rows.find((i) => i.row.severity === "critical") ??
    rows.find((i) => i.row.state === "fail");
  if (!issue)
    return (
      <p>مانعی در شواهد قطعی پیدا نشد. موارد نامشخص را جداگانه بررسی کنید.</p>
    );
  return (
    <section className="rounded-xl border-s-4 border-amber-500 bg-base-200/50 p-4 space-y-2">
      <h2 className="font-bold">
        {issue.row.rule === 1 ? (
          <>
            دسترسی <bdi>{issue.agent}</bdi> به این صفحه مسدود است
          </>
        ) : (
          <>اولویت اصلاح · {guidance[issue.row.rule - 1][0]}</>
        )}
      </h2>
      <Evidence row={issue.row} at={report.at} action />
    </section>
  );
}

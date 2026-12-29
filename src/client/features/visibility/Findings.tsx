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
export function Cards({ report }: { report?: Report }) {
  return (
    <section className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
      {[...new Set(catalog.map((x) => x.surface))].map((service) => {
        const all = catalog.filter((i) => i.surface === service);
        const run = report?.runs.find((r) => r.agent === all[0].agent);
        return (
          <article
            className="space-y-2 rounded-xl border border-base-300 bg-base-100 p-4 text-sm"
            key={service}
          >
            <h3 className="font-bold text-base">
              <bdi dir="ltr">{service}</bdi>
            </h3>
            {run && report ? (
              <p>
                {run.critical ? "مانع بحرانی · " : ""}
                {run.score === null
                  ? "نتیجهٔ موقت · داده کافی نیست"
                  : "امتیاز " + num(run.score)}{" "}
                · پوشش {num(run.coverage)}٪ · {num(report.urls.length)} صفحه ·{" "}
                {formatPersianDate(report.at)}
              </p>
            ) : (
              <p>
                {report ? "راهنمای کنترل محتوا · بدون امتیاز" : "بررسی نشده"}
              </p>
            )}
            {all.map((item) => {
              const x = report?.access[item.agent];
              return (
                <p key={item.agent}>
                  {purpose[item.purpose]} · <bdi dir="ltr">{item.agent}</bdi>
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
            {report && service === "Google AI Overviews" && (
              <p>محدودیت snippet مشاهده‌شده در {num(report.snippet)} صفحه</p>
            )}
            <a
              className="link link-primary"
              href={all[0].docs_url}
              target="_blank"
              rel="noreferrer"
            >
              مستندات رسمی
            </a>
            <p>
              ثبت مستقیم در دسترس نیست.{" "}
              {service === "Copilot"
                ? "کشف در Bing را بررسی کنید."
                : service === "Gemini"
                  ? "کنترل محتوا مستقل از جست‌وجوی گوگل است."
                  : "قواعد مسیرهای عمومی را بازبینی کنید."}
            </p>
          </article>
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
        {action && "مشاهده راه رفع · "}
        <bdi>R{row.rule}</bdi> · {title} · {states[row.state]} ·{" "}
        {severity[row.severity]} · <bdi dir="ltr">{row.url}</bdi>
      </summary>
      <div className="space-y-1 pt-2">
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
}: {
  report: Report;
  download?: (filters: Filters) => ReactNode;
}) {
  const [f, set] = useState<Filters>({
    agent: agents[0],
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
      <h2 className="font-bold">ممیزی و گزارش‌ها · {report.version}</h2>
      <div className="flex flex-wrap gap-2">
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
          placeholder="/path"
          value={f.path}
          onChange={(e) => change({ path: e.target.value })}
        />
        {download?.(f)}
      </div>
      {run && (
        <p>
          وزن قبول {num(run.pass)} · خطا {num(run.fail)} · نامشخص{" "}
          {num(run.unknown)} · یافته‌ها {num(rows.length)}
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

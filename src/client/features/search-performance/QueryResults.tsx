import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { ChevronDown, Download } from "lucide-react";
import { ExternalUrlCell, shortPageLabel } from "@/client/components/table/url";
import { buildCsv, downloadCsv } from "@/client/lib/csv";
import {
  opportunities,
  queryAdvice,
  summarizeQueries,
  type Opportunity,
  type QueryPair,
} from "@/shared/queryInsights";
import type { QuerySegment } from "@/types/schemas/search-performance";
type Props = { projectId: string; onInspect: (url: string) => void };
const options: Record<Opportunity, string> = {
  all: "همهٔ نتایج",
  low: "نمایش زیاد، کلیک کم",
  zero: "بدون کلیک",
  near: "نزدیک ۱۰ نتیجهٔ اول",
};
const fmt = (n: number) =>
  n.toLocaleString("fa-IR", { maximumFractionDigits: 2 });
const percent = (n: number) =>
  n > 0 && n < 0.01 ? "کمتر از ۰٫۰۱٪" : fmt(n) + "٪";
function saveRows(rows: QueryPair[], segment: QuerySegment) {
  downloadCsv(
    "queries-" + segment + ".csv",
    buildCsv(
      [
        "عبارت",
        "صفحه",
        "نمایش",
        "کلیک",
        "نرخ کلیک (درصد)",
        "میانگین رتبه",
        "پیشنهاد",
      ],
      rows.map((r) => [
        r.query,
        r.page,
        r.impressions,
        r.clicks,
        (r.clicks * 100) / r.impressions,
        r.position,
        queryAdvice(r),
      ]),
    ),
  );
}
function PairRow({
  row,
  projectId,
  onInspect,
}: { row: QueryPair } & Pick<Props, "projectId" | "onInspect">) {
  const advice = queryAdvice(row);
  const ctr = (row.clicks * 100) / row.impressions;
  return (
    <li className="min-w-0 py-3">
      <div className="grid gap-3 md:grid-cols-[minmax(0,1fr)_minmax(17rem,0.8fr)] md:items-center">
        <div className="min-w-0 space-y-1">
          <div className="font-semibold leading-6 wrap-anywhere">
            <bdi>{row.query}</bdi>
          </div>
          <ExternalUrlCell
            value={row.page}
            label={shortPageLabel(row.page)}
            className="inline-flex max-w-full items-center gap-1 text-xs link link-primary"
          />
        </div>
        <dl className="grid grid-cols-4 gap-1 text-center text-xs tabular-nums">
          {["نمایش", "کلیک", "نرخ کلیک", "رتبه"].map((label, i) => (
            <div key={label}>
              <dt className="text-base-content/65">{label}</dt>
              <dd
                className={
                  "mt-1 font-semibold " +
                  (i === 1 && !row.clicks
                    ? "text-warning-content bg-warning/40 rounded"
                    : "")
                }
              >
                {
                  [
                    fmt(row.impressions),
                    fmt(row.clicks),
                    percent(ctr),
                    fmt(row.position),
                  ][i]
                }
              </dd>
            </div>
          ))}
        </dl>
      </div>
      <details className="mt-1 group/row">
        <summary className="inline-flex items-center gap-1 cursor-pointer text-xs text-primary font-medium py-1.5">
          پیشنهاد بهبود{" "}
          <ChevronDown className="size-3 group-open/row:rotate-180" />
        </summary>
        <div className="space-y-2 bg-base-200/60 p-3 rounded-xl">
          <p className="leading-6">{advice}</p>
          <div className="flex flex-wrap gap-2">
            <Link
              to="/p/$projectId/content"
              params={{ projectId }}
              search={{
                page: row.page,
                title: shortPageLabel(row.page),
                keyword: row.query.slice(0, 100),
                mode: "page",
                brief: (
                  "عبارت جست‌وجو شده «" +
                  row.query +
                  "»\n" +
                  advice
                ).slice(0, 500),
              }}
              className="btn btn-sm btn-primary"
            >
              بهبود همین صفحه
            </Link>
            <button
              type="button"
              className="btn btn-sm btn-outline"
              onClick={() => onInspect(row.page)}
            >
              مقایسهٔ دوره‌ای صفحه
            </button>
          </div>
        </div>
      </details>
    </li>
  );
}
export function QueryResults({
  pairs,
  segment,
  projectId,
  onInspect,
}: { pairs: QueryPair[]; segment: QuerySegment } & Pick<
  Props,
  "projectId" | "onInspect"
>) {
  const [mode, setMode] = useState<Opportunity>("all");
  const [minimum, setMinimum] = useState(30);
  const [maxCtr, setMaxCtr] = useState(2);
  const [limit, setLimit] = useState(3);
  const { rows, queries, clicks, impressions, ctr } = summarizeQueries(
    pairs,
    mode,
    mode === "low" ? minimum : 1,
    maxCtr,
  );
  const missed = rows.filter(
    (r) => r.clicks === 0 && r.impressions >= (mode === "low" ? minimum : 30),
  );
  const missedViews = missed.reduce((sum, r) => sum + r.impressions, 0);
  return (
    <>
      <div
        className="flex flex-wrap items-center gap-1.5"
        role="group"
        aria-label="فرصت‌های بهبود"
      >
        {opportunities.map((o) => (
          <button
            type="button"
            key={o}
            aria-pressed={o === mode}
            className={
              "btn btn-sm rounded-full text-xs " +
              (o === mode ? "btn-primary" : "btn-ghost border-base-300")
            }
            onClick={() => {
              setMode(o);
              setLimit(3);
            }}
          >
            {options[o]}
          </button>
        ))}
      </div>
      {mode === "near" && (
        <p className="text-xs">میانگین رتبه بیشتر از ۱۰ و حداکثر ۲۰ است.</p>
      )}
      {mode === "low" && (
        <div className="flex flex-wrap gap-3 text-xs">
          <label>
            حداقل نمایش{" "}
            <select
              className="select select-sm w-auto"
              value={minimum}
              onChange={(e) => {
                setMinimum(Number(e.target.value));
                setLimit(3);
              }}
            >
              {[1, 10, 30, 50, 100, 500, 1000].map((n) => (
                <option key={n} value={n}>
                  {fmt(n)}
                </option>
              ))}
            </select>
          </label>
          <label>
            حداکثر نرخ کلیک{" "}
            <select
              className="select select-sm w-auto"
              value={maxCtr}
              onChange={(e) => {
                setMaxCtr(Number(e.target.value));
                setLimit(3);
              }}
            >
              {[0.5, 1, 2, 3, 5, 10].map((n) => (
                <option key={n} value={n}>
                  {percent(n)}
                </option>
              ))}
            </select>
          </label>
        </div>
      )}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-primary/5 p-3">
        <p role="status" className="text-xs leading-6 font-medium">
          جمع فیلتر فعلی · {fmt(queries)} عبارت · {fmt(impressions)} نمایش ·{" "}
          {fmt(clicks)} کلیک · نرخ کلیک {percent(ctr)}
        </p>
        <button
          type="button"
          disabled={!rows.length}
          className="btn btn-xs btn-ghost"
          onClick={() => saveRows(rows, segment)}
        >
          <Download size={14} />
          دریافت CSV
        </button>
      </div>
      {missed.length > 0 && mode !== "zero" && (
        <p className="text-xs leading-6 text-base-content/75">
          در {fmt(missed.length)} ردیف با حداقل{" "}
          {fmt(mode === "low" ? minimum : 30)} نمایش، مجموعاً {fmt(missedViews)}{" "}
          نمایش ثبت شده و هیچ کلیکی نگرفته‌اند.
        </p>
      )}
      {rows.length ? (
        <>
          <ol className="divide-y divide-base-300">
            {rows.slice(0, limit).map((r) => (
              <PairRow
                key={JSON.stringify([r.query, r.page])}
                row={r}
                projectId={projectId}
                onInspect={onInspect}
              />
            ))}
          </ol>
          {rows.length > limit && (
            <button
              type="button"
              className="btn btn-sm btn-outline w-full"
              onClick={() => setLimit((n) => n + 10)}
            >
              نمایش بیشتر · {fmt(rows.length - limit)} ردیف دیگر
            </button>
          )}
        </>
      ) : (
        <p className="text-sm leading-6">
          {pairs.length
            ? "هیچ ردیفی با این شرایط پیدا نشد. فیلتر فرصت‌ها را تغییر دهید."
            : "در این بازه با فیلترهای فعلی عبارتی پیدا نشد. بازهٔ طولانی‌تر یا گروه دیگری را امتحان کنید."}
        </p>
      )}
    </>
  );
}

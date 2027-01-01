import {
  queryPatterns,
  type QueryPair as InputPair,
} from "@/shared/queryInsights";
import type { scopeMeta } from "@/shared/searchViews";
import type { Preset } from "@/shared/quickWins";
import { normalizeTopicText } from "@/shared/contentClusters";
import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { Download, ArrowUpLeft } from "lucide-react";
import { ExternalUrlCell, shortPageLabel } from "@/client/components/table/url";
import { buildCsv, downloadCsv } from "@/client/lib/csv";
import { actionFor, quickWins } from "@/shared/quickWins";
import type { Opportunity as QueryPair } from "@/shared/quickWins";
const fmt = (n: number) =>
  n.toLocaleString("fa-IR", { maximumFractionDigits: 2 });
type Scope = ReturnType<typeof scopeMeta>;
function save(
  rows: QueryPair[],
  scope: Scope,
  minimum: number,
  preset: Preset,
) {
  downloadCsv(
    "quick-wins.csv",
    buildCsv(
      [
        "عبارت",
        "صفحه",
        "نمایش",
        "کلیک",
        "نرخ کلیک (درصد)",
        "میانگین جایگاه",
        "امتیاز",
        "مبنای مقایسه",
        "اقدام",
        "منبع",
        "کشور",
        "دستگاه",
        "از",
        "تا",
        "تاریخ دریافت",
        "نسخه",
        "حداقل نمایش",
        "فیلتر",
      ],
      rows.map((r) => [
        r.query,
        r.page,
        r.impressions,
        r.clicks,
        (100 * r.clicks) / r.impressions,
        r.position,
        r.score,
        r.reason,
        actionFor(r).advice,
        scope.source + " · " + scope.property + " · web · final",
        scope.country,
        scope.device,
        scope.start,
        scope.end,
        scope.fetchedAt,
        scope.version,
        minimum,
        preset,
      ]),
    ),
  );
}
function OpportunityCard({
  row,
  projectId,
  index,
}: {
  row: QueryPair;
  projectId: string;
  index: number;
}) {
  const { label, advice } = actionFor(row);
  const ctr = (100 * row.clicks) / row.impressions;
  return (
    <li className="space-y-4 rounded-2xl border border-base-300 bg-base-100 p-4 sm:p-5 shadow-sm">
      <div className="grid items-center gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(20rem,0.9fr)]">
        <div className="flex items-start gap-3 min-w-0">
          <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-primary/10 font-bold text-primary">
            {fmt(index + 1)}
          </span>
          <div className="min-w-0">
            <h2 className="font-bold wrap-anywhere">
              <bdi>{row.query}</bdi>
            </h2>
            <ExternalUrlCell
              value={row.page}
              className="inline-flex max-w-full items-center gap-1 text-xs link link-primary"
            />
          </div>
        </div>
        <dl className="grid grid-cols-2 gap-y-3 sm:grid-cols-4 rounded-xl bg-base-200/60 py-3 text-center text-xs">
          {[
            ["میانگین جایگاه", fmt(row.position)],
            ["نمایش", fmt(row.impressions)],
            ["کلیک", fmt(row.clicks)],
            [
              "نرخ کلیک",
              ctr > 0 && ctr < 0.01 ? "کمتر از ۰٫۰۱٪" : fmt(ctr) + "٪",
            ],
          ].map(([title, value]) => (
            <div key={title}>
              <dt className="text-base-content/65">{title}</dt>
              <dd className="mt-1 text-sm font-bold tabular-nums wrap-anywhere">
                {value}
              </dd>
            </div>
          ))}
        </dl>
      </div>
      <div className="flex flex-wrap items-end justify-between gap-3 border-t border-base-200 pt-3">
        <div className="min-w-0 flex-1 basis-72 text-sm leading-7 wrap-anywhere">
          <strong className="text-primary">{label}</strong>
          <p>{advice}</p>
          <p className="text-xs leading-6">
            امتیاز {fmt(row.score)} · {row.reason}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            className="btn btn-sm btn-ghost"
            to="/p/$projectId/search-performance"
            params={{ projectId }}
            search={{ focusPage: row.page }}
          >
            تحلیل صفحه
          </Link>
          <Link
            className="btn btn-sm btn-primary"
            to="/p/$projectId/content"
            params={{ projectId }}
            search={{
              page: row.page,
              title: shortPageLabel(row.page),
              keyword: row.query.slice(0, 100),
              mode: "page",
              brief: advice.slice(0, 500),
            }}
          >
            بهبود صفحه <ArrowUpLeft size={15} />
          </Link>
        </div>
      </div>
    </li>
  );
}
export function Results({
  scope,
  pairs,
  projectId,
  partial,
}: {
  pairs: InputPair[];
  projectId: string;
  partial: boolean;
  scope: Scope;
}) {
  const [minimum, setMinimum] = useState(10);
  const [mode, setMode] = useState("all");
  const [search, setSearch] = useState("");
  const [limit, setLimit] = useState(10);
  const [preset, setPreset] = useState<Preset>("standard");
  const [brand, setBrand] = useState("");
  const [segment, setSegment] = useState("all");
  const [intent, setIntent] = useState<"all" | "question" | "purchase">("all");
  const pattern = queryPatterns[intent];
  const filterIntent = pattern
    ? new RegExp(pattern.replace("(?i)", ""), "iu")
    : null;
  const words = brand
    .split(/[,،]/u)
    .map((w) => normalizeTopicText(w))
    .filter(Boolean);
  const { count, rows } = quickWins(pairs, minimum, preset, words);
  const filtered = rows.filter(
    (r) =>
      (!filterIntent || filterIntent.test(r.query)) &&
      (!words.length ||
        segment === "all" ||
        words.some((word) =>
          (" " + normalizeTopicText(r.query) + " ").includes(" " + word + " "),
        ) ===
          (segment === "brand")) &&
      (mode === "all" ||
        (mode === "zero"
          ? r.clicks === 0
          : mode === "near"
            ? r.position > 10
            : r.position <= 10)) &&
      (r.query + " " + r.page)
        .toLowerCase()
        .includes(search.trim().toLowerCase()),
  );
  return (
    <>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <label className="text-sm">
          معیار انتخاب
          <select
            className="select mt-1 w-full min-h-11"
            value={preset}
            onChange={(e) => {
              const v = e.target.value;
              if (
                v !== "standard" &&
                v !== "small" &&
                v !== "near" &&
                v !== "lowCtr" &&
                v !== "protect"
              )
                return;
              setPreset(v);
              setMinimum(v === "small" ? 1 : 10);
              setMode("all");
              setLimit(10);
            }}
          >
            <option value="standard">فرصت‌های معمول · ۴ تا ۱۵</option>
            <option value="small">سایت کم‌داده · ۴ تا ۲۰</option>
            <option value="near">نزدیک صفحهٔ اول · بالای ۱۰ تا ۲۰</option>
            <option value="lowCtr">
              کمتر از میانگین گروه یا آستانهٔ ۲٪ · ۴ تا ۱۰
            </option>
            <option value="protect">حفاظت از جایگاه زیر ۴</option>
          </select>
        </label>
        <label className="text-sm">
          نام برند
          <input
            className="input mt-1 min-h-11 w-full"
            value={brand}
            placeholder="نام‌ها را با ویرگول جدا کنید"
            onChange={(e) => setBrand(e.target.value)}
          />
        </label>
        <label className="text-sm">
          عبارت‌های برند
          <select
            disabled={!words.length}
            className="select mt-1 min-h-11 w-full"
            value={words.length ? segment : "all"}
            onChange={(e) => setSegment(e.target.value)}
          >
            <option value="all">همهٔ عبارت‌ها</option>
            <option value="brand">با نام برند</option>
            <option value="other">بدون نام برند</option>
          </select>
        </label>
        <label className="text-sm">
          نشانهٔ هدف جست‌وجو
          <select
            className="select mt-1 w-full min-h-11"
            value={intent}
            onChange={(e) => {
              const value = e.target.value;
              if (
                value === "all" ||
                value === "purchase" ||
                value === "question"
              )
                setIntent(value);
            }}
          >
            <option value="all">همهٔ هدف‌ها</option>
            <option value="question">پرسش</option>
            <option value="purchase">خرید یا قیمت</option>
          </select>
        </label>
      </div>
      <details className="text-sm leading-7">
        <summary className="cursor-pointer font-medium">
          چرا تعداد با فرصت‌های سرچ کنسول متفاوت است؟
        </summary>
        <p>
          سرچ کنسول برای هر عبارت بهترین صفحه در جایگاه ۵ تا ۲۰ را انتخاب
          می‌کند. اینجا هر عبارت و صفحه جدا سنجیده می‌شود. در این نمونه{" "}
          {fmt(pairs.filter((r) => r.impressions < minimum).length)} ردیف زیر
          حداقل نمایش است. نتایج محدود به ردیف‌های دریافت‌شده‌اند. هدف بر اساس
          واژه‌های پرسشی یا تجاری تخمین زده می‌شود. با کمتر از ۱۰ نمایش فقط روند
          را دنبال کنید. میانگین جایگاه با تغییر ترکیب عبارت‌ها تغییر می‌کند و
          برابر رتبهٔ لحظه‌ای نیست.
        </p>
      </details>
      <div className="grid grid-cols-1 gap-2 min-[400px]:grid-cols-3 sm:gap-4">
        {[
          ["عبارت و صفحهٔ بررسی‌شده", count],
          [minimum < 10 ? "نامزد بررسی" : "فرصت رشد", rows.length],
          ["صفحهٔ متمایز", new Set(rows.map((r) => r.page)).size],
        ].map(([label, n]) => (
          <div
            className="rounded-xl border border-base-300 bg-base-100 p-3 sm:p-4"
            key={label}
          >
            <div className="text-xs text-base-content/70">{label}</div>
            <div className="mt-1 text-xl font-bold">{fmt(Number(n))}</div>
          </div>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <input
          className="input min-w-0 flex-1 basis-48"
          type="search"
          aria-label="جست‌وجوی عبارت یا نشانی"
          placeholder="جست‌وجوی عبارت یا نشانی…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <select
          className="select w-auto"
          aria-label="نوع فرصت"
          value={mode}
          onChange={(e) => setMode(e.target.value)}
        >
          <option value="all">همهٔ فرصت‌ها</option>
          <option value="top">جایگاه ۴ تا ۱۰</option>
          <option value="near">نزدیک به ۱۰ نتیجهٔ اول</option>
          <option value="zero">بدون کلیک</option>
        </select>
        <select
          className="select w-auto"
          aria-label="حداقل نمایش"
          value={minimum}
          onChange={(e) => setMinimum(Number(e.target.value))}
        >
          {[1, 10, 50, 100, 500].map((n) => (
            <option key={n} value={n}>
              حداقل {fmt(n)} نمایش
            </option>
          ))}
        </select>
        <button
          className="btn btn-outline"
          disabled={!filtered.length}
          onClick={() => save(filtered, scope, minimum, preset)}
        >
          <Download size={16} /> CSV
        </button>
      </div>
      <p className="text-xs leading-6 text-base-content/70">
        {fmt(filtered.length)} نتیجه · امتیاز بر اساس نمایش بدون کلیک، جایگاه و
        فاصله از نرخ کلیک گروه مشابه است. برای مقایسه حداقل ۳ نمونه و ۳۰۰ نمایش
        لازم است. این امتیاز پیش‌بینی کلیک نیست.
      </p>
      {filtered.length === 0 ? (
        <p className="rounded-xl bg-base-200 p-5 text-sm" role="status">
          {partial
            ? "در داده‌های دریافت‌شده هنوز موردی با این شرایط پیدا نشد."
            : !count
              ? "سرچ کنسول برای این بازه و کشور داده‌ای برنگرداند."
              : "فرصتی با این شرایط پیدا نشد. حداقل نمایش یا فیلترها را تغییر دهید."}
        </p>
      ) : (
        <ol className="space-y-3">
          {filtered.slice(0, limit).map((row, index) => (
            <OpportunityCard
              key={JSON.stringify([row.query, row.page])}
              row={row}
              index={index}
              projectId={projectId}
            />
          ))}
        </ol>
      )}
      {limit < filtered.length && (
        <button
          className="btn btn-outline w-full"
          onClick={() => setLimit(limit + 10)}
        >
          نمایش نتایج بیشتر
        </button>
      )}
    </>
  );
}

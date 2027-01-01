import { useState } from "react";
import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { GitCompareArrows, ChevronDown } from "lucide-react";
import {
  listFinalVersions,
  compareFinalVersions,
} from "@/serverFunctions/reports";
import { reportsQueryKey } from "./shared";
import { formatPersianDate } from "@/shared/format";
type Result = Extract<
  Awaited<ReturnType<typeof compareFinalVersions>>,
  { issue: null }
>;
type Row = Result["rows"][number];
const labels = {
  better: "بهبود وضعیت",
  worse: "افت وضعیت",
  gap: "کاهش یا تغییر پوشش داده",
  restored: "داده در دسترس شد",
  changed: "تغییر جزئیات",
  dated: "فقط تاریخ عوض شد",
  added: "بخش جدید",
  absent: "در نسخهٔ جدید نیست",
  same: "بدون تغییر",
};
const statuses = {
  critical: "اولویت بالا",
  review: "نیازمند بررسی",
  available: "دارای داده",
  missing: "بدون داده",
  old: "قدیمی",
  error: "خواندن ناموفق",
};
const fa = (n: number) => n.toLocaleString("fa-IR");
const stamp = (d: string) =>
  formatPersianDate(d, { dateStyle: "medium", timeStyle: "short" });
function column(part: Row["before"], label: string, other: Row["after"]) {
  return (
    <div className="min-w-0 space-y-1 rounded-lg bg-base-200/60 p-3">
      <h4 className="font-bold">
        {label} · {part ? statuses[part.level] : "ثبت نشده"}
      </h4>
      {part && (
        <>
          {part.date && (
            <p className="text-xs text-base-content/75">
              تاریخ داده · {part.date}
            </p>
          )}
          <p>{part.body}</p>
          <p>
            <strong>گام بعدی</strong> · {part.next}
          </p>
          {part.readings.map((s, i) => (
            <p
              className={
                "border-t border-base-300 py-1 " +
                (other?.readings.includes(s) ? "" : "font-semibold")
              }
              key={i}
            >
              {s}
            </p>
          ))}
        </>
      )}
    </div>
  );
}
function Changes({ rows, site }: Result) {
  const [view, set] = useState("changes");
  const filters = [
    { id: "changes", name: "تغییرات", test: (r: Row) => r.kind !== "same" },
    { id: "risk", name: "افت وضعیت", test: (r: Row) => r.kind === "worse" },
    { id: "better", name: "بهبود", test: (r: Row) => r.kind === "better" },
    {
      id: "gap",
      name: "قدیمی یا ناقص",
      test: (r: Row) =>
        [r.before, r.after].some(
          (p) => !p || ["old", "missing", "error"].includes(p.level),
        ),
    },
    { id: "all", name: "همه", test: () => true },
  ];
  const visible = rows.filter(filters.find((f) => f.id === view)!.test);
  return (
    <div className="space-y-2 text-sm leading-7 [overflow-wrap:anywhere]">
      <div
        role="group"
        aria-label="نمایش تفاوت‌ها"
        className="flex flex-wrap gap-2"
      >
        {filters.map((f) => (
          <button
            type="button"
            key={f.id}
            aria-pressed={view === f.id}
            onClick={() => set(f.id)}
            className={
              "btn btn-sm min-h-11 " +
              (view === f.id ? "btn-primary" : "btn-ghost bg-base-200")
            }
          >
            {f.name} · {fa(rows.filter(f.test).length)}
          </button>
        ))}
      </div>
      <p className="text-xs leading-6 text-base-content/75">
        <bdi>{site}</bdi> · بهبود و افت بر اساس تغییر اولویت رسیدگی در
        گزارش‌هاست. دادهٔ قدیمی یا ناقص در این دو عدد محاسبه نمی‌شود.
      </p>
      <p role="status" className="empty:hidden">
        {!visible.length &&
          (view === "changes"
            ? "وضعیت، داده‌ها و راهکارهای بخش‌ها یکسان‌اند. برای دیدن جزئیات «همه» را انتخاب کنید."
            : "بخشی با این وضعیت وجود ندارد.")}
      </p>
      {visible.map((r) => (
        <details key={r.title} className="border-t border-base-300">
          <summary className="cursor-pointer min-h-12 py-2">
            <span className="font-bold">{r.title}</span>
            {" · "}
            <span
              className={
                r.kind === "better"
                  ? "text-success"
                  : r.kind === "worse"
                    ? "text-error"
                    : "text-base-content/75"
              }
            >
              {labels[r.kind]}
            </span>
            {r.before && r.after && r.before.level !== r.after.level && (
              <span className="block text-xs leading-6">
                از {statuses[r.before.level]} به {statuses[r.after.level]}
              </span>
            )}
          </summary>
          {r.reason && <p className="text-sm my-2">{r.reason}</p>}
          {r.metrics.length > 0 && (
            <div className="mb-2 flex flex-wrap gap-3">
              {r.metrics.map((m) => (
                <p key={m.name}>
                  <strong>{m.name}</strong> از {fa(m.from)} به {fa(m.to)} ·{" "}
                  {m.delta === 0
                    ? "ثابت"
                    : (m.delta > 0 ? "افزایش " : "کاهش ") +
                      fa(Math.abs(m.delta)) +
                      " " +
                      m.unit}
                </p>
              ))}
            </div>
          )}
          <div className="grid gap-2 md:grid-cols-2">
            {column(r.before, "قدیمی‌تر", r.after)}
            {column(r.after, "جدیدتر", r.before)}
          </div>
        </details>
      ))}
    </div>
  );
}
function History({ projectId }: { projectId: string }) {
  const list = useInfiniteQuery({
    queryKey: [...reportsQueryKey(projectId), "final-versions"],
    initialPageParam: 0,
    queryFn: ({ pageParam }) =>
      listFinalVersions({ data: { projectId, offset: pageParam } }),
    getNextPageParam: (last, _, offset) =>
      last.more ? offset + 100 : undefined,
    staleTime: 0,
    gcTime: 0,
  });
  const versions = Array.from(
    new Map(
      list.data?.pages.flatMap((p) => p.items.map((i) => [i.id, i] as const)),
    ).values(),
  );
  const [pair, choose] = useState<[string, string]>();
  const recent =
    versions.slice(0, -1).find((v) => v.id === pair?.[1]) ?? versions[0];
  const recentIndex = versions.indexOf(recent);
  const prior =
    versions.find(
      (v) =>
        v.id === pair?.[0] &&
        v.id !== recent?.id &&
        versions.indexOf(v) > recentIndex,
    ) ?? versions[recentIndex + 1];
  const compare = useQuery({
    queryKey: ["final-diff", projectId, prior?.id, recent?.id],
    queryFn: () =>
      compareFinalVersions({ data: { projectId, ids: [prior.id, recent.id] } }),
    enabled: !!prior && !!recent,
    gcTime: 0,
    retry: false,
  });
  if (list.isPending) return <p role="status">در حال دریافت نسخه‌ها…</p>;
  if (list.isError)
    return (
      <button
        type="button"
        className="btn min-h-11"
        onClick={() => void list.refetch()}
      >
        دریافت دوبارهٔ نسخه‌ها
      </button>
    );
  if (versions.length < 2)
    return (
      <p role="status">
        برای مقایسه، دو گزارش نهایی لازم است. پس از به‌روزرسانی داده‌های سایت،
        نسخهٔ جدید بسازید.
      </p>
    );
  const data = compare.data;
  return (
    <div className="space-y-3 pt-2 text-sm">
      <div className="grid gap-3 md:grid-cols-2">
        {[prior, recent].map((v, i) => (
          <div key={i} className="min-w-0">
            <div className="flex items-center justify-between gap-2">
              <label className="font-bold" htmlFor={"version-" + i}>
                {i ? "نسخهٔ جدیدتر" : "نسخهٔ قدیمی‌تر"}
              </label>
              <Link
                to="/p/$projectId/reports/$reportId"
                params={{ projectId, reportId: v.id }}
                className="btn btn-ghost text-primary min-h-11"
              >
                مشاهدهٔ نسخه
              </Link>
            </div>
            <select
              id={"version-" + i}
              value={v.id}
              className="select w-full min-h-11 max-w-full"
              onChange={(e) => {
                const id = e.target.value;
                choose(
                  i
                    ? [
                        versions.indexOf(prior) >
                        versions.findIndex((o) => o.id === id)
                          ? prior.id
                          : versions[versions.findIndex((o) => o.id === id) + 1]
                              .id,
                        id,
                      ]
                    : [id, recent.id],
                );
              }}
            >
              {versions.map((o, j) => (
                <option
                  key={o.id}
                  value={o.id}
                  disabled={i ? j === versions.length - 1 : j <= recentIndex}
                >
                  {stamp(o.createdAt)}
                  {o.title.includes("نسخه")
                    ? " · " + o.title.slice(o.title.lastIndexOf("نسخه"))
                    : ""}
                </option>
              ))}
            </select>
          </div>
        ))}
      </div>
      {list.hasNextPage && (
        <button
          type="button"
          className="btn min-h-11"
          disabled={list.isFetchingNextPage}
          onClick={() => void list.fetchNextPage()}
        >
          نسخه‌های قدیمی‌تر
        </button>
      )}
      {compare.isPending ? (
        <p role="status">در حال مقایسه…</p>
      ) : compare.isError ? (
        <div role="alert">
          دریافت مقایسه ممکن نشد.{" "}
          <button
            type="button"
            className="btn min-h-11"
            onClick={() => {
              void list.refetch();
              void compare.refetch();
            }}
          >
            تلاش دوباره
          </button>
        </div>
      ) : data?.issue === "site" ? (
        <p role="alert">دامنهٔ این دو گزارش یکسان نیست.</p>
      ) : data?.issue === "format" ? (
        <p role="alert">
          این نسخه ساختار قابل مقایسه ندارد. نسخهٔ دیگری انتخاب کنید.
        </p>
      ) : (
        data && <Changes {...data} key={prior.id + recent.id} />
      )}
    </div>
  );
}
export function FinalComparison({ projectId }: { projectId: string }) {
  const [open, toggle] = useState(false);
  return (
    <div className="border-t border-base-300 pt-2" data-ph-mask="">
      <button
        className="btn btn-outline min-h-11 gap-2 w-full sm:w-auto"
        type="button"
        aria-expanded={open}
        onClick={() => toggle(!open)}
      >
        <GitCompareArrows size={18} aria-hidden />
        مقایسهٔ نسخه‌ها
        <ChevronDown
          size={16}
          aria-hidden
          className={open ? "rotate-180" : ""}
        />
      </button>
      {open && <History projectId={projectId} />}
    </div>
  );
}

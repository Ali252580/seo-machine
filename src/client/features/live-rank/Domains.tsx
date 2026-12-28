import { type Run, type Target, scope } from "@/shared/liveRank";
import type { liveHistory } from "@/serverFunctions/liveRank";
import { devices, num } from "./Forms";
import { formatPersianDate } from "@/shared/format";
import { MapPin, Plus, ChevronRight, Globe } from "lucide-react";
export function configKey(t: Target) {
  return scope({ ...t, query: "" });
}
export function groupRuns(runs: Run[]) {
  const groups = new Map<string, Run[]>();
  for (const run of runs) {
    const k = configKey(run.target);
    const list = groups.get(k) ?? [];
    list.push(run);
    groups.set(k, list);
  }
  return groups;
}
export type Data = Awaited<ReturnType<typeof liveHistory>>;
export function Domains({
  data,
  add,
  select,
}: {
  data: Data;
  add: () => void;
  select: (key: string) => void;
}) {
  const groups = groupRuns(data.runs);
  return (
    <div className="card bg-base-100 border border-base-300">
      <div className="card-body gap-0 p-0">
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 pt-4 pb-3">
          <div>
            <h2 className="text-sm font-semibold">دامنه‌های تحت ردیابی</h2>
            <p className="mt-1 flex items-center gap-1 text-xs text-base-content/70">
              <MapPin className="size-3.5 shrink-0" aria-hidden="true" />
              پیش‌فرض دامنه‌های جدید{" "}
              <strong>
                {data.country === "IR" ? "ایران، تهران" : data.country} · سرور
                ایران
              </strong>
            </p>
          </div>
          <button
            className="btn btn-primary btn-sm gap-1"
            onClick={add}
            disabled={!data.editable || !data.domain}
          >
            <Plus className="size-3.5" />
            افزودن دامنه
          </button>
        </div>
        <div className="divide-y divide-base-300 border-t border-base-300">
          {!groups.size && (
            <div className="px-5 py-10 text-center space-y-3">
              <div className="mx-auto flex size-10 items-center justify-center rounded-xl bg-base-200">
                <Globe className="size-5 text-base-content/40" />
              </div>
              <p className="text-sm font-medium text-base-content/70">
                هنوز دامنه‌ای برای ردیابی اضافه نشده است
              </p>
              <p className="text-xs text-base-content/40">
                {data.domain
                  ? "برای شروع ردیابی، دامنه را اضافه کنید."
                  : "ابتدا دامنهٔ سایت را در پروژه ثبت کنید."}
              </p>
            </div>
          )}
          {Array.from(groups, ([key, runs]) => {
            const t = runs[0].target;
            const last = runs.find((r) => r.snapshot)?.snapshot;
            const pending = runs.filter((r) => !r.finished).length;
            return (
              <button
                key={key}
                type="button"
                onClick={() => select(key)}
                className="relative flex w-full items-center gap-3 px-3 py-3 sm:px-4 pointer-fine:py-2 transition-colors hover:bg-base-200/50 text-start cursor-pointer"
              >
                <div className="min-w-0 flex-1 pointer-events-none">
                  <p className="font-medium truncate" title={t.target}>
                    <bdi>{t.target}</bdi>
                  </p>
                  <p className="text-xs text-base-content/60">
                    <strong className="text-base-content/80">
                      {t.country}، {t.city}
                    </strong>{" "}
                    · {devices[t.device]} · سرور ایران · {t.locale} · عمق{" "}
                    {num(t.depth)} ·{" "}
                    {t.mode === "subdomains"
                      ? "با زیردامنه"
                      : t.mode === "domain"
                        ? "دامنه"
                        : "نشانی دقیق"}
                    {last && (
                      <> · آخرین بررسی {formatPersianDate(last.observedAt)}</>
                    )}
                    {!!pending && <> · {num(pending)} در صف یا در حال اجرا</>}
                  </p>
                </div>
                <div className="hidden sm:flex items-center gap-6 text-sm pointer-events-none">
                  <div className="text-center">
                    <p className="text-xs uppercase tracking-wide text-base-content/60">
                      کلمات کلیدی
                    </p>
                    <p className="font-mono font-medium">
                      {new Set(runs.map((r) => r.target.query)).size}
                    </p>
                  </div>
                </div>
                <ChevronRight className="size-4 shrink-0 text-base-content/40 pointer-events-none" />
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

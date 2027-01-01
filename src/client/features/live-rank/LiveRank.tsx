import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { liveHistory, changeLiveRun } from "@/serverFunctions/liveRank";
import { type Run, type Target } from "@/shared/liveRank";
import { getStandardErrorMessage } from "@/client/lib/error-messages";
import { WorkerPanel, failures, outstanding } from "./WorkerPanel";
import { NewCheck } from "./Forms";
import { Results } from "./Results";
import { Modal } from "@/client/components/Modal";
import { Layout } from "./Layout";
import { X, ArrowLeft } from "lucide-react";
import { RankTrackingDetailHeader } from "./RankTrackingDetailHeader";
import { configKey, groupRuns, Domains, type Data } from "./Domains";
import { type ComparePeriod } from "@/types/schemas/rank-tracking";
import {
  LOCATION_OPTIONS,
  getIsoCountryCode,
} from "@/shared/keyword-locations";
import { Overview } from "./Overview";

type Actions = {
  start: (t: Target, extra?: string[]) => void;
  cancel: (run: Run) => void;
  select: (key: string) => void;
  configure: (edit: boolean) => void;
  busy: boolean;
  projectId: string;
};
function Detail({
  runs,
  data,
  actions,
}: {
  runs: Run[];
  data: Data;
  actions: Actions;
}) {
  const [period, setPeriod] = useState<ComparePeriod>("1d");
  const t = runs[0].target;
  const lastCheckedAt =
    runs.find((r) => r.snapshot)?.snapshot?.observedAt ?? null;
  const pending = runs.filter((r) => !r.finished);
  const locationCode =
    LOCATION_OPTIONS.find(
      (l) => getIsoCountryCode(l.code) === t.country.toLowerCase(),
    )?.code ?? 0;
  const config = {
    id: runs[0].id,
    projectId: actions.projectId,
    domain: t.target,
    locationName: t.city + ", " + t.country,
    locationCode,
    languageCode: t.locale.split("-")[0],
    devices: t.device,
    scheduleInterval: "manual" as const,
    serpDepth: t.depth,
    isActive: true,
    createdAt: runs[0].created,
    lastCheckedAt,
    nextCheckAt: null,
    lastSkipReason: null,
  };
  const sibling = data.runs.find(
    (r) =>
      configKey({ ...t, device: r.target.device }) === configKey(r.target) &&
      r.target.device !== t.device,
  );
  function checkAll() {
    if (pending.length) return;
    const queries = [...new Set(runs.map((r) => r.target.query))];
    actions.start(t, queries.slice(1));
  }
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          className="btn btn-ghost min-h-11 gap-1 text-primary"
          onClick={() => actions.select("")}
        >
          <ArrowLeft className="size-3" />
          بازگشت به دامنه‌ها
        </button>
        <span role="status" className="text-sm font-medium">
          {new Set(runs.map((r) => r.target.query)).size.toLocaleString("fa")}{" "}
          عبارت
          {pending.length > 0 && (
            <> · {pending.length.toLocaleString("fa")} بررسی در انتظار نتیجه</>
          )}
        </span>
      </div>
      <div className="flex-1 flex flex-col min-w-0 border border-base-300 rounded-xl bg-base-100 overflow-hidden">
        <RankTrackingDetailHeader
          config={config}
          run={{ lastCheckedAt }}
          hasBothDevices={!!sibling}
          activeDevice={t.device}
          onActiveDeviceChange={(device) =>
            actions.select(configKey({ ...t, device }))
          }
          comparePeriod={period}
          onComparePeriodChange={setPeriod}
          onEdit={() => actions.configure(true)}
          onToggleAddKeywords={() => actions.configure(false)}
          onCheckNow={checkAll}
          checkBusy={actions.busy}
          checkDisabled={!data.editable || !!pending.length}
        />
        <div className="px-4 pb-3 text-xs text-base-content/60">
          اجرای خودکار پس از افزودن کلمات یا شروع بررسی · بدون سرویس رتبه‌گیری
          تجاری
        </div>
        {outstanding(runs).map((r) => (
          <div
            key={r.id}
            role="status"
            className="flex items-center flex-wrap gap-3 px-4 py-2 text-sm bg-warning/10"
          >
            <strong>{r.target.query}</strong>
            {failures[r.error!]}
            <button
              className="btn btn-sm ms-auto"
              disabled={actions.busy || !data.editable || pending.length > 0}
              onClick={() => actions.start(r.target)}
            >
              بررسی دوباره
            </button>
          </div>
        ))}
        {pending.map((r) => (
          <div
            key={r.id}
            className="flex justify-between items-center border-t border-base-300 px-4 py-2 gap-3 text-sm"
          >
            <span className="truncate">{r.target.query}</span>
            <span>
              {r.retryAt && r.retryAt > Date.now()
                ? "در انتظار تلاش خودکار پس از محدودیت ۴۲۹"
                : r.started
                  ? Date.now() - Date.parse(r.started) > 90000
                    ? "ارتباط قطع شده"
                    : "در حال بررسی"
                  : "در صف سرور ایران"}
            </span>
            <button
              className="btn btn-sm btn-outline btn-primary"
              disabled={actions.busy || !data.editable || !!r.started}
              onClick={() => actions.cancel(r)}
            >
              لغو
            </button>
          </div>
        ))}
        <Overview runs={runs} />
        <div className="p-4">
          <Results
            period={period}
            runs={runs}
            start={
              data.editable && !actions.busy && !pending.length
                ? actions.start
                : undefined
            }
          />
        </div>
      </div>
    </div>
  );
}
async function submitRun(data: Parameters<typeof changeLiveRun>[0]["data"]) {
  const a = data.action;
  if (a.kind !== "start" || !a.extra?.length) return changeLiveRun({ data });
  const result = await changeLiveRun({
    data: { ...data, action: { ...a, extra: a.extra.slice(0, 14) } },
  });
  for (let i = 14; i < a.extra.length; i += 15) {
    const { id, query } = a.extra[i];
    await changeLiveRun({
      data: {
        projectId: data.projectId,
        id,
        action: {
          kind: "start",
          target: { ...a.target, query },
          extra: a.extra.slice(i + 1, i + 15),
        },
      },
    });
  }
  return result;
}
export function LiveRank({ projectId }: { projectId: string }) {
  const [page, go] = useState(0);
  const key = ["personal-live-rank", projectId];
  const cache = useQueryClient();

  const [selected, select] = useState("");
  const [form, setForm] = useState<"settings" | "add" | null>(null);
  const query = useQuery({
    queryKey: page ? [...key, page] : key,
    queryFn: () => liveHistory({ data: { projectId, page } }),
    retry: false,
    refetchInterval: (q) =>
      q.state.data?.worker.online && q.state.data?.runs.some((r) => !r.finished)
        ? 5000
        : 30000,
  });
  const change = useMutation({
    mutationFn: submitRun,
    onError: () => cache.invalidateQueries({ queryKey: key }),
    retry: 1,
    onSuccess: async (run) => {
      await cache.invalidateQueries({ queryKey: key });
      if (run) {
        go(0);
        select(configKey(run.target));
      }

      setForm(null);
    },
  });
  const data = query.data;
  if (!data)
    return (
      <Layout>
        {query.isError ? (
          <button className="btn" onClick={() => query.refetch()}>
            دریافت ناموفق بود، تلاش دوباره
          </button>
        ) : (
          <div className="skeleton h-32" />
        )}
      </Layout>
    );
  const busy = change.isPending;
  function close() {
    if (!busy) {
      setForm(null);
      change.reset();
    }
  }
  const actions: Actions = {
    projectId,
    busy,
    select,
    configure: (edit) => setForm(edit ? "settings" : "add"),
    cancel: (r) =>
      change.mutate({ projectId, id: r.id, action: { kind: "cancel" } }),
    start: (target, other = []) =>
      change.mutate({
        projectId,
        id: crypto.randomUUID(),
        action: {
          kind: "start",
          target,
          extra: other.map((q) => ({ id: crypto.randomUUID(), query: q })),
        },
      }),
  };
  const runs = groupRuns(data.runs).get(selected);
  return (
    <Layout>
      {runs ? (
        <Detail data={data} runs={runs} actions={actions} />
      ) : (
        <>
          <Domains data={data} add={() => setForm("add")} select={select} />
        </>
      )}
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <span>
          در این صفحه · منتظر{" "}
          {data.runs.filter((r) => !r.finished).length.toLocaleString("fa")} ·
          ناموفق {data.runs.filter((r) => r.error).length.toLocaleString("fa")}{" "}
          · انقضای صف پس از ۲۴ ساعت
        </span>
        {page > 0 && (
          <button className="btn" onClick={() => go(page - 1)}>
            جدیدتر
          </button>
        )}
        {data.hasMore && (
          <button className="btn" onClick={() => go(page + 1)}>
            قدیمی‌تر
          </button>
        )}
      </div>
      <WorkerPanel data={data} projectId={projectId} />
      {form && (
        <Modal onClose={close} labelledBy="live-title" maxWidth="max-w-lg">
          <div className="flex items-center justify-between">
            <h2 id="live-title" className="text-lg font-semibold">
              {form === "settings"
                ? "تنظیمات بررسی جدید"
                : runs
                  ? "افزودن کلمه"
                  : "افزودن دامنه"}
            </h2>
            <button
              className="btn btn-ghost btn-sm btn-square"
              aria-label="بستن"
              disabled={busy}
              onClick={close}
            >
              <X className="size-4" />
            </button>
          </div>
          {form === "settings" && (
            <p className="text-xs">
              با تغییر شرایط، ردیابی جدا ساخته می‌شود و سابقهٔ قبلی باقی
              می‌ماند.
            </p>
          )}
          <NewCheck
            {...data}
            initial={runs?.[0].target}
            edit={form === "settings"}
            start={actions.start}
            busy={busy}
          />
          {change.isError && (
            <p role="alert" className="text-error">
              {getStandardErrorMessage(
                change.error,
                "ذخیره انجام نشد. ورودی‌ها و اتصال را بررسی کنید.",
              )}
            </p>
          )}
        </Modal>
      )}
      {change.isError && !form && <p role="alert">ایجاد بررسی انجام نشد.</p>}
    </Layout>
  );
}

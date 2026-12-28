import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { liveHistory, changeLiveRun } from "@/serverFunctions/liveRank";
import { type Run, type Target } from "@/shared/liveRank";
import { getStandardErrorMessage } from "@/client/lib/error-messages";
import { NewCheck, ObservationForm } from "./Forms";
import { Results } from "./Results";
import { Modal } from "@/client/components/Modal";
import { Layout } from "./Layout";
import { X, ArrowLeft } from "lucide-react";
import { RankTrackingDetailHeader } from "../rank-tracking/RankTrackingDetailHeader";
import { configKey, groupRuns, Domains, type Data } from "./Domains";
import { type ComparePeriod } from "@/types/schemas/rank-tracking";
import {
  LOCATION_OPTIONS,
  getIsoCountryCode,
} from "@/shared/keyword-locations";
import { Overview } from "./Overview";

type Actions = {
  start: (t: Target, extra?: string[]) => void;
  resume: (run: Run) => void;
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
  const pending = runs.filter((r) => !r.snapshot);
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
    if (pending.length) {
      actions.resume(pending[0]);
      return;
    }
    const queries = [...new Set(runs.map((r) => r.target.query))];
    actions.start(t, queries.slice(1));
  }
  return (
    <div className="space-y-3">
      <button
        className="btn btn-ghost btn-xs gap-1 -ml-2 text-base-content/60"
        onClick={() => actions.select("")}
      >
        <ArrowLeft className="size-3" />
        بازگشت به دامنه‌ها
      </button>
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
          checkDisabled={!data.editable}
        />
        <div className="px-4 pb-3 text-xs text-base-content/60">
          ثبت دستی با تأیید شما · بدون مصرف اعتبار · دریافت خودکار غیرفعال
        </div>
        {pending.map((r) => (
          <div
            key={r.id}
            className="flex justify-between items-center border-t border-base-300 px-4 py-2 gap-3 text-sm"
          >
            <span className="truncate">{r.target.query}</span>
            <button
              className="btn btn-sm btn-outline btn-primary"
              disabled={actions.busy || !data.editable}
              onClick={() => actions.resume(r)}
            >
              ادامه بررسی
            </button>
          </div>
        ))}
        <Overview runs={runs} />
        <div className="p-4">
          <Results
            period={period}
            runs={runs}
            start={
              data.editable && !actions.busy
                ? (target) => {
                    const wait = pending.find(
                      (p) => p.target.query === target.query,
                    );
                    if (wait) actions.resume(wait);
                    else actions.start(target);
                  }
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
  const key = ["personal-live-rank", projectId];
  const cache = useQueryClient();
  const [active, open] = useState<Run | null>(null);
  const [selected, select] = useState("");
  const [form, setForm] = useState<"settings" | "add" | null>(null);
  const query = useQuery({
    queryKey: key,
    queryFn: () => liveHistory({ data: { projectId } }),
    retry: false,
  });
  const change = useMutation({
    mutationFn: submitRun,
    onError: () => cache.invalidateQueries({ queryKey: key }),
    retry: 1,
    onSuccess: async (run) => {
      await cache.invalidateQueries({ queryKey: key });
      if (run) select(configKey(run.target));
      open(run?.snapshot ? null : run);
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
      open(null);
      setForm(null);
      change.reset();
    }
  }
  const actions: Actions = {
    projectId,
    busy,
    select,
    configure: (edit) => setForm(edit ? "settings" : "add"),
    resume: open,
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
          <p className="text-xs text-base-content/60">
            مشاهدهٔ شخصی گوگل · بدون مصرف اعتبار · دریافت خودکار غیرفعال
          </p>
        </>
      )}
      {!data.editable && <p>ثبت مشاهده به دسترسی مدیریت پروژه نیاز دارد.</p>}
      {change.isSuccess && change.data?.snapshot && !active && (
        <p className="text-xs text-success" role="status">
          مشاهده ذخیره شد.
        </p>
      )}
      {(form || active) && (
        <Modal
          onClose={close}
          labelledBy="live-title"
          maxWidth={active ? "max-w-3xl" : "max-w-lg"}
        >
          <div className="flex items-center justify-between">
            <h2 id="live-title" className="text-lg font-semibold">
              {active
                ? "بررسی زنده"
                : form === "settings"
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
          {active ? (
            <ObservationForm
              key={active.id}
              run={active}
              busy={busy}
              save={(input) =>
                change.mutate({
                  projectId,
                  id: active.id,
                  action: { kind: "save", input },
                })
              }
              cancel={() =>
                change.mutate({
                  projectId,
                  id: active.id,
                  action: { kind: "cancel" },
                })
              }
              close={close}
            />
          ) : (
            <NewCheck
              {...data}
              initial={runs?.[0].target}
              edit={form === "settings"}
              start={actions.start}
              busy={busy}
            />
          )}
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
      {change.isError && !active && !form && (
        <p role="alert">ایجاد بررسی انجام نشد.</p>
      )}
    </Layout>
  );
}

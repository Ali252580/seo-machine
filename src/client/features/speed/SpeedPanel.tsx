import { SpeedStatus } from "./SpeedStatus";
import { useState, useEffect, useRef } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { Monitor, Smartphone, RefreshCw, Gauge, X } from "lucide-react";
import { readSpeed } from "@/serverFunctions/speed";
import { devices, type Device, speedHref } from "@/shared/speed/model";
import { type View, fa, when, deviceName, address } from "./format";
import { ReportCards, Compare } from "./ReportCards";
import { Findings } from "./Findings";
import { Trend, RoundReport } from "./History";
import { SlowReport } from "./SlowReport";
import { Weekly } from "./Weekly";
import { useSpeedChange } from "./SpeedToday";
import { Picker } from "./Picker";
function RunButton({
  r,
  send,
  busy,
  quick = false,
}: View & { quick?: boolean }) {
  const modal = useRef<HTMLDialogElement>(null);
  const page = r.page;
  const [now, time] = useState(Date.now());
  useEffect(() => {
    if (!r.retryAt || r.retryAt <= Date.now()) return;
    const t = setTimeout(() => time(Date.now()), r.retryAt - Date.now() + 50);
    return () => clearTimeout(t);
  }, [r.retryAt]);
  if (!r.canManage)
    return quick ? null : <p>برای شروع بررسی، دسترسی مدیر پروژه لازم است.</p>;
  if (!page) return null;
  const cooldown = !quick && !!r.retryAt && r.retryAt > now;
  const fee = r.unlimited || (!quick && !r.enabled) ? 0 : 1;
  const confirmId = quick ? "quick-confirm" : "sp-confirm";
  const label = quick
    ? "بررسی پاسخ سرور"
    : !r.current?.lab
      ? "بررسی با PageSpeed"
      : r.current.lab.engine === "audit"
        ? "بررسی با PageSpeed"
        : "بررسی دوباره با PageSpeed";
  return (
    <>
      <button
        type="button"
        className={quick ? "btn btn-outline" : "btn btn-primary"}
        disabled={
          busy ||
          !!r.job ||
          cooldown ||
          (!quick && !r.enabled && !r.crux) ||
          page.source === "history"
        }
        onClick={() => modal.current?.showModal()}
      >
        <RefreshCw size={16} aria-hidden />
        {label}
      </button>
      {cooldown && <small>نوبت مجاز بعدی {when(r.retryAt)}</small>}
      <dialog ref={modal} className="modal" aria-labelledby={confirmId}>
        <div className="modal-box max-w-md text-start">
          <header>
            <h3 id={confirmId}>
              {label}
              {!quick && " · " + deviceName(r.device)}
            </h3>
            <button
              type="button"
              aria-label="بستن"
              className="btn btn-square btn-ghost"
              onClick={() => modal.current?.close()}
            >
              <X size={18} />
            </button>
          </header>
          <bdi className="sp-file" dir="ltr">
            {page.url}
          </bdi>
          <div className="sp-flex justify-between">
            {fee > 0 && <strong>هر سنجش موفق ۱ اعتبار از شارژ اکانت</strong>}
            <details className="sp-cost-details">
              <summary className="cursor-pointer text-sm text-primary">
                جزئیات بررسی
              </summary>
              <p className="sp-muted">
                {quick
                  ? "زمان پاسخ سرور و دریافت HTML اندازه‌گیری می‌شود. "
                  : "گوگل بارگذاری صفحه را روی دستگاه انتخابی شبیه‌سازی می‌کند. "}
                {(!quick || r.crux) &&
                  "نشانی عمومی صفحه به گوگل ارسال می‌شود. "}
                {r.crux && "دادهٔ کاربران Chrome هم در صورت وجود ثبت می‌شود. "}
                مشاهده، خطا و نتیجهٔ ذخیره‌شده هزینه ندارند.
              </p>
            </details>
          </div>
          <div className="sp-flex mt-4">
            <button
              className="btn btn-primary"
              type="button"
              disabled={busy}
              onClick={() => {
                modal.current?.close();
                if (quick)
                  send({
                    op: "quick",
                    device: r.device,
                    page: page.id,
                    consent: true,
                    request: crypto.randomUUID(),
                  });
                else
                  send({
                    op: "run",
                    device: r.device,
                    page: page.id,
                    consent: true,
                    request: crypto.randomUUID(),
                    explicit: !!r.current?.lab,
                  });
              }}
            >
              شروع بررسی
            </button>
            <button
              type="button"
              className="btn"
              onClick={() => modal.current?.close()}
            >
              انصراف
            </button>
          </div>
        </div>
      </dialog>
    </>
  );
}
export function SpeedPanel({
  projectId,
  search,
}: {
  projectId: string;
  search: string;
}) {
  const params = new URLSearchParams(search);
  const device: Device | undefined =
    params.get("device") === "desktop"
      ? "desktop"
      : params.has("device")
        ? "mobile"
        : undefined;
  const data = {
    projectId,
    pageId: params.get("pageId") ?? undefined,
    device,
    shot: params.get("shot") ?? undefined,
  };
  const nav = useNavigate();
  const client = useQueryClient();
  const q = useQuery({
    queryKey: ["speed", projectId, data],
    queryFn: () => readSpeed({ data }),
    retry: false,
    staleTime: 30000,
    refetchInterval: (query) =>
      query.state.data?.active
        ? query.state.data.job && query.state.data.job.due > Date.now()
          ? 30000
          : 5000
        : false,
  });
  const change = useSpeedChange(projectId);
  const r = q.data;
  const active = useRef(false);
  useEffect(() => {
    if (!r) return;
    if (active.current && !r.active) {
      void client.invalidateQueries({ queryKey: ["billing-account"] });
      void client.invalidateQueries({ queryKey: ["speedToday", projectId] });
      void client.invalidateQueries({ queryKey: ["speedSummary", projectId] });
    }
    active.current = !!r.active;
  }, [r, projectId, client]);
  if (!r)
    return (
      <section className="sp-box" role="status">
        {q.isPending ? (
          "در حال دریافت گزارش‌های ذخیره‌شده…"
        ) : (
          <>
            دریافت گزارش سرعت ممکن نشد. دسترسی پروژه را بررسی کنید.{" "}
            <button className="btn" onClick={() => void q.refetch()}>
              تلاش دوباره
            </button>
          </>
        )}
      </section>
    );
  const view = { projectId, r, send: change.mutate, busy: change.isPending };
  const pick = (pageId: string, d: Device) =>
    void nav({
      to: "/p/$projectId/speed",
      params: { projectId },
      search: () => ({ pageId, device: d }),
    });
  const page = r.page;

  return (
    <section
      id="speed"
      className="speed"
      aria-label="سرعت سایت"
      data-ph-mask=""
    >
      <header>
        <h1>
          <Gauge size={23} aria-hidden />
          سرعت سایت
        </h1>
        <span>
          {fa(r.covered)} از {fa(r.pages.length)} صفحه بررسی شده
        </span>
      </header>
      <SlowReport summary={r.summary} projectId={projectId} />
      <section className="sp-box sp-controls">
        {r.pages.length ? (
          <Picker r={r} pick={pick} />
        ) : (
          <div className="sp-flex">
            <p>صفحه‌ای برای بررسی ثبت نشده است.</p>
            <a
              className="btn btn-primary min-h-11"
              href={"/p/" + encodeURIComponent(projectId) + "/settings"}
            >
              تنظیم دامنه
            </a>
            <a
              className="btn btn-outline min-h-11"
              href={"/p/" + encodeURIComponent(projectId) + "/context"}
            >
              صفحات کلیدی
            </a>
          </div>
        )}
        {page && address(page.url).length > 36 && (
          <details className="sp-address">
            <summary>نشانی کامل صفحه</summary>
            <bdi className="sp-file" dir="ltr">
              {address(page.url)}
            </bdi>
          </details>
        )}
        {!page && data.pageId && (
          <p role="alert">این صفحه در فهرست مجاز این پروژه نیست.</p>
        )}
        <div className="sp-flex">
          <div className="sp-switch" role="group" aria-label="دستگاه">
            {devices.map((d) => {
              const Icon = d === "mobile" ? Smartphone : Monitor;
              return (
                <button
                  type="button"
                  key={d}
                  aria-pressed={d === r.device}
                  disabled={!page}
                  onClick={() => page && pick(page.id, d)}
                >
                  <Icon size={16} aria-hidden />
                  {deviceName(d)}
                </button>
              );
            })}
          </div>
          {data.shot && page ? (
            <a
              className="btn btn-outline"
              href={speedHref(projectId, page.id, r.device)}
            >
              بازگشت به آخرین نتیجه
            </a>
          ) : (
            <RunButton key={(page?.id ?? "") + r.device} {...view} />
          )}
        </div>
        <p className="sp-muted">
          PageSpeed امروز · {fa(r.used)} از {fa(r.limit)} درخواست ·{" "}
          {r.unlimited
            ? "اکانت مدیر با دسترسی نامحدود"
            : "موجودی اکانت " + fa(r.balance) + " اعتبار"}{" "}
        </p>
        {data.shot && (
          <p className="sp-note">
            {r.current?.id === data.shot
              ? "نتیجهٔ ذخیره‌شده را می‌بینید."
              : "این نسخه در دسترس نیست. آخرین نتیجه را می‌بینید."}
          </p>
        )}
      </section>
      {change.isError && (
        <p role="alert" className="sp-note">
          {change.variables?.op === "quick"
            ? "پاسخ معتبر دریافت نشد. چند لحظه بعد یک بار دیگر بررسی کنید."
            : "درخواست ثبت نشد. دسترسی، زمان مجاز و نسخهٔ تنظیمات را بررسی کنید."}{" "}
          <button className="btn" onClick={() => void q.refetch()}>
            به‌روزرسانی
          </button>
        </p>
      )}
      {change.isSuccess && change.variables.op !== "quick" && (
        <p role="status" className="sp-muted">
          {change.variables.op === "run"
            ? "درخواست بررسی ثبت شد."
            : change.variables.op === "save"
              ? "در اقدام‌های امروز ثبت شد."
              : "تغییرات ثبت شد."}
        </p>
      )}
      {page && (
        <>
          <SpeedStatus r={r} />
          <ReportCards
            r={r}
            archive={!!data.shot}
            serverCheck={
              r.canManage && !data.shot ? (
                <>
                  {change.isPending && change.variables.op === "quick" ? (
                    <span role="status">در حال بررسی پاسخ سرور…</span>
                  ) : (
                    <RunButton key={page.id + r.device} {...view} quick />
                  )}
                </>
              ) : null
            }
          />
          {r.current?.lab && r.before?.lab && (
            <Compare before={r.before.lab} after={r.current.lab} />
          )}
          <Findings {...view} focus={params.get("finding") ?? undefined} />
          <Trend {...view} />
        </>
      )}
      {r.covered > 0 && (
        <a
          className="btn btn-outline min-h-11"
          href={"/p/" + encodeURIComponent(projectId) + "/reports#final-seo"}
        >
          گزارش نهایی سئو
        </a>
      )}
      <Weekly key={r.schedule.revision} {...view} />
      <RoundReport {...view} />
    </section>
  );
}

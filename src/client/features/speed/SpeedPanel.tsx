import { useState, useEffect, useRef } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { Monitor, Smartphone, RefreshCw, Gauge, X } from "lucide-react";
import { readSpeed } from "@/serverFunctions/speed";
import { devices, type Device, speedHref } from "@/shared/speed/model";
import {
  type View,
  type Report,
  fa,
  when,
  phaseText,
  deviceName,
  explain,
  address,
} from "./format";
import { ReportCards, Compare } from "./ReportCards";
import { Findings } from "./Findings";
import { Trend, RoundReport } from "./History";
import { SlowReport } from "./SlowReport";
import { Weekly } from "./Weekly";
import { useSpeedChange } from "./SpeedToday";
import { Picker } from "./Picker";
function QuickButton({ r, send, busy }: View) {
  const { page } = r;
  if (!page || page.source === "history" || !r.canManage || r.crux || r.field)
    return null;
  return (
    <button
      type="button"
      className="btn btn-primary"
      disabled={busy}
      onClick={() => send({ op: "quick", page: page.id })}
    >
      سنجش سریع · رایگان
    </button>
  );
}
function RunButton({ r, send, busy }: View) {
  const modal = useRef<HTMLDialogElement>(null);
  const page = r.page;
  const [now, time] = useState(Date.now());
  useEffect(() => {
    if (!r.retryAt || r.retryAt <= Date.now()) return;
    const t = setTimeout(() => time(Date.now()), r.retryAt - Date.now() + 50);
    return () => clearTimeout(t);
  }, [r.retryAt]);
  if (!r.canManage) return <p>برای شروع بررسی، دسترسی مدیر پروژه لازم است.</p>;
  if (!page) return null;
  const cooldown = !!r.retryAt && r.retryAt > now;
  const fee = r.unlimited || !r.enabled ? 0 : 1;
  const label = !r.current?.lab
    ? "شروع بررسی"
    : r.current.lab.engine === "audit"
      ? "بررسی جزئیات"
      : "بازآزمایی همین صفحه";
  return (
    <>
      <button
        type="button"
        className={!r.psi && !r.crux ? "btn btn-outline" : "btn btn-primary"}
        disabled={
          busy ||
          !!r.job ||
          cooldown ||
          (!r.enabled && !r.crux) ||
          page.source === "history"
        }
        onClick={() => modal.current?.showModal()}
      >
        <RefreshCw size={16} aria-hidden />
        {label === "شروع بررسی" ? "تست آزمایشگاهی" : label}
      </button>
      {cooldown && <small>نوبت مجاز بعدی {when(r.retryAt)}</small>}
      <dialog ref={modal} className="modal" aria-labelledby="sp-confirm">
        <div className="modal-box max-w-md text-start">
          <header>
            <h3 id="sp-confirm">
              {label} · {deviceName(r.device)}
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
            <strong>{fee ? "هر تست موفق ۱ اعتبار" : "رایگان"}</strong>
            <details className="sp-cost-details">
              <summary className="cursor-pointer text-sm text-primary">
                جزئیات بررسی
              </summary>
              <p className="sp-muted">
                گوگل نشانی عمومی صفحه را بررسی می‌کند.{" "}
                {fee
                  ? "فقط نتیجهٔ آزمایشگاهی تازه و موفق از شارژ اکانت کم می‌شود. "
                  : ""}
                مشاهده، نتیجهٔ ذخیره‌شده، خطا و داده‌های کاربران واقعی
                رایگان‌اند.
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
              شروع تست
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
function Notice({ r }: { r: Report }) {
  const j = r.job,
    l = r.last;
  return (
    <div role="status" aria-live="polite">
      {j && (
        <p className="sp-note">
          {j.kind === "confirm"
            ? "تست تأییدی"
            : j.tries
              ? "تلاش مجدد"
              : "بررسی سرعت"}{" "}
          · {phaseText[j.phase]}{" "}
          {j.due > Date.now() && " · پس از " + when(j.due)} · بستن صفحه اجرا را
          متوقف نمی‌کند.
        </p>
      )}
      {!j && l && l.lab?.engine !== "audit" && (
        <div className="sp-note">
          <strong>تست آزمایشگاهی · {phaseText[l.phase]}</strong> · {when(l.at)}
          {l.cached
            ? " · استفاده از کش"
            : l.charged !== undefined
              ? " · کسر از شارژ اکانت " + fa(l.charged) + " اعتبار"
              : null}
          {l.labError && <p>آزمایشگاه · {explain(l.labError)}</p>}
          {l.fieldError && r.field && <p>CrUX · {explain(l.fieldError)}</p>}
          {((l.labError && r.current?.lab) || (l.fieldError && r.field)) && (
            <p>آخرین نتیجهٔ موفق هر منبع با تاریخ خودش نمایش داده می‌شود.</p>
          )}
        </div>
      )}
    </div>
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
      to: "/p/$projectId/recommendations",
      params: { projectId },
      hash: "speed",
      hashScrollIntoView: false,
      search: () => ({ tab: "speed", pageId, device: d }),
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
        <h2>
          <Gauge size={23} aria-hidden />
          سرعت سایت
        </h2>
        <span>
          {fa(r.covered)} از {fa(r.pages.length)} صفحهٔ شناخته‌شده دارای نتیجه
        </span>
      </header>
      <SlowReport summary={r.summary} projectId={projectId} />
      <section className="sp-box sp-controls">
        {r.pages.length ? (
          <Picker r={r} pick={pick} />
        ) : (
          <p>
            برای شروع، دامنه یا یک صفحهٔ عمومی مجاز در صفحات کلیدی پروژه ثبت
            کنید.
          </p>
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
          {!data.shot && <QuickButton {...view} />}
          {change.isPending && change.variables.op === "quick" && (
            <span role="status">در حال سنجش…</span>
          )}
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
          سهمیهٔ امروز {fa(r.used)} از {fa(r.limit)} تست ·{" "}
          {r.unlimited
            ? "اکانت مدیر با دسترسی نامحدود"
            : "موجودی اکانت " + fa(r.balance) + " اعتبار"}{" "}
        </p>
        {data.shot && (
          <p className="sp-note">
            {r.current?.id === data.shot
              ? "در حال مشاهدهٔ شاهد ثبت‌شده هستید."
              : "این شاهد در دسترس نیست. آخرین نتیجهٔ موجود نمایش داده می‌شود."}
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
          <Notice r={r} />
          <ReportCards r={r} archive={!!data.shot} />
          {r.current?.lab && r.before?.lab && (
            <Compare before={r.before.lab} after={r.current.lab} />
          )}
          <Findings {...view} focus={params.get("finding") ?? undefined} />
          <Trend {...view} />
        </>
      )}
      <Weekly key={r.schedule.revision} {...view} />
      <RoundReport {...view} />
    </section>
  );
}

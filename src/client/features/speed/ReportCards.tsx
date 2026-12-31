import { Activity, Gauge, ChevronDown } from "lucide-react";
import { grade, scoreLabel, verdict, type Lab } from "@/shared/speed/model";
import { comparable } from "@/shared/speed/monitor";
import {
  type View,
  fa,
  deviceName,
  when,
  short,
  value,
  hint,
  explain,
} from "./format";
function Status({ label }: { label: string }) {
  return (
    <span className="sp-status" data-grade={label}>
      {label}
    </span>
  );
}
function Metric({
  m,
  n,
  field = false,
}: {
  m: string;
  n?: number | null;
  field?: boolean;
}) {
  return (
    <div>
      <dt>
        <bdi>{m === "si" ? "Speed Index" : m.toUpperCase()}</bdi>
        <span>{hint[m]}</span>
      </dt>
      <dd>{value(m, n)}</dd>
      {field && (m === "lcp" || m === "inp" || m === "cls") && (
        <dd>
          <Status label={grade(n ?? null, m)} />
        </dd>
      )}
    </div>
  );
}
export function ReportCards({
  r,
  archive,
  serverCheck,
}: Pick<View, "r"> & { archive: boolean; serverCheck: React.ReactNode }) {
  const lab = r.current?.lab,
    f = r.field,
    issue = r.last?.fieldError;
  return (
    <div className="sp-cards">
      <section className="sp-box">
        <header>
          <h3>
            <Gauge size={19} aria-hidden />
            عملکرد صفحه
          </h3>
          <span>
            {lab?.engine === "audit"
              ? "Lighthouse ممیزی"
              : "PageSpeed Insights"}
          </span>
        </header>
        {lab ? (
          <>
            <div className="sp-score">
              <div className="sp-gauge" data-grade={scoreLabel(lab.score)}>
                <svg viewBox="0 0 100 100" aria-hidden>
                  <circle cx="50" cy="50" r="44" />
                  <circle
                    cx="50"
                    cy="50"
                    r="44"
                    pathLength="100"
                    strokeDasharray={lab.score + " 100"}
                  />
                </svg>
                <strong>{fa(lab.score)}</strong>
                <small>از ۱۰۰</small>
              </div>
              <div>
                <Status label={scoreLabel(lab.score)} />
                <dl>
                  <Metric m="lcp" n={lab.lcp} />
                </dl>
              </div>
            </div>
            <p className="sp-muted">
              امتیاز عملکرد · {deviceName(r.device)} · {when(lab.at)}
            </p>
            {lab.version && (
              <p className="sp-muted">
                نسخهٔ Lighthouse <bdi>{lab.version}</bdi>
              </p>
            )}
            <details>
              <summary>
                جزئیات آزمایش <ChevronDown size={16} aria-hidden />
              </summary>
              <dl className="sp-detail">
                {(["fcp", "tbt", "cls", "si"] as const).map(
                  (m) => lab[m] !== null && <Metric m={m} n={lab[m]} key={m} />,
                )}
              </dl>
              <p>نشانی نهایی</p>
              <bdi className="sp-file" dir="ltr">
                {lab.url}
              </bdi>
            </details>
          </>
        ) : (
          <>
            <p className="sp-empty">
              {!r.enabled
                ? "بررسی با PageSpeed غیرفعال است."
                : "برای این صفحه و دستگاه امتیازی ثبت نشده است."}
            </p>
            {r.page && (
              <a
                className="sp-link"
                href={
                  "https://pagespeed.web.dev/analysis?url=" +
                  encodeURIComponent(r.page.url) +
                  "&form_factor=" +
                  r.device
                }
                target="_blank"
                rel="noreferrer"
              >
                تحلیل در PageSpeed گوگل ↗
              </a>
            )}
          </>
        )}
      </section>
      {(f || r.crux || archive) && (
        <section className="sp-box">
          <header>
            <h3>
              <Activity size={19} aria-hidden />
              تجربهٔ کاربران واقعی
            </h3>
            {f && <Status label={verdict(f)} />}
          </header>
          {f ? (
            <>
              <p className="sp-muted">
                CrUX · {deviceName(f.device)} ·{" "}
                {f.scope === "origin"
                  ? "کل مبدأ سایت، نه این صفحه"
                  : "همین صفحه"}{" "}
                · صدک ۷۵
              </p>
              <dl className="sp-vitals">
                {(["lcp", "inp", "cls"] as const).map((m) => (
                  <Metric key={m} m={m} n={f[m]} field />
                ))}
              </dl>
              <p className="sp-muted">
                {short(f.start)} تا {short(f.end)}
              </p>
              {f.inp === null && f.lcp !== null && f.cls !== null && (
                <p>
                  دادهٔ تعامل کافی نیست. ارزیابی با LCP و CLS انجام شده است.
                </p>
              )}
              <p className="sp-muted">دریافت {when(f.at)}</p>
            </>
          ) : (
            <p className="sp-empty">
              {issue
                ? explain(issue)
                : r.crux
                  ? "هنوز گزارشی از کاربران واقعی دریافت نشده است."
                  : "برای این نمونه دادهٔ کاربران واقعی ثبت نشده است."}
            </p>
          )}
          {r.crux && (
            <p className="sp-muted">
              دورهٔ ۲۸ روزهٔ کاربران واقعی با بازآزمایی فوری تغییر نمی‌کند.
            </p>
          )}
          {r.page && !archive && (
            <div className="sp-flex">
              <a
                className="sp-link"
                href={
                  "https://cruxvis.withgoogle.com/#/?view=cwvsummary&url=" +
                  encodeURIComponent(new URL(r.page.url).origin) +
                  "&identifier=origin&device=ALL&periodStart=0&periodEnd=-1&display=p75s"
                }
                target="_blank"
                rel="noreferrer"
              >
                تجربهٔ کاربران در گوگل ↗
              </a>
            </div>
          )}
        </section>
      )}
      {!archive && r.page && (r.probe || serverCheck) && (
        <details className="sp-box">
          <summary>پاسخ سرور و حجم HTML</summary>
          <p className="sp-muted">
            برای بررسی تأخیر سرور، زمان دریافت فایل HTML را بدون بارگذاری تصاویر
            و اسکریپت‌ها اندازه بگیرید. این تست مستقل از دستگاه است و برای
            دریافت امتیاز PageSpeed لازم نیست.
          </p>
          {r.probe && (
            <>
              <dl className="sp-detail">
                <div>
                  <dt>زمان پاسخ</dt>
                  <dd>{fa(r.probe.ms)} میلی‌ثانیه</dd>
                </div>
                <div>
                  <dt>دریافت کامل HTML</dt>
                  <dd>{fa(r.probe.download)} میلی‌ثانیه</dd>
                </div>
                <div>
                  <dt>حجم HTML</dt>
                  <dd>{fa(Math.round(r.probe.bytes / 102.4) / 10)} کیلوبایت</dd>
                </div>
                <div>
                  <dt>تغییر مسیر</dt>
                  <dd>{fa(r.probe.redirects)}</dd>
                </div>
              </dl>
              <p className="sp-muted">
                {when(r.probe.at)} · سنجش از سرور SEO Machine
              </p>
            </>
          )}
          {serverCheck}
        </details>
      )}
    </div>
  );
}
export function Compare({ before, after }: { before: Lab; after: Lab }) {
  if (!comparable(before, after))
    return (
      <p className="sp-box">
        قابل مقایسه نیست. دستگاه، نشانی نهایی، موتور و نسخهٔ اصلی باید یکسان و
        مشخص باشند.
      </p>
    );
  return (
    <section className="sp-box">
      <h3>مقایسه با تست قبلی</h3>
      <p className="sp-muted">
        از {when(before.at)} تا {when(after.at)}
      </p>
      <div className="sp-deltas">
        {(["score", "lcp", "cls", "fcp", "tbt", "si"] as const).map((m) => {
          const a = before[m],
            b = after[m];
          if (a === null || b === null) return null;
          const diff = b - a;
          return (
            <div key={m}>
              <strong>{m === "score" ? "امتیاز" : m.toUpperCase()}</strong>
              <span>
                {value(m, a)} ← {value(m, b)}
              </span>
              <small>
                {diff === 0
                  ? "بدون تغییر"
                  : (diff > 0 ? "افزایش " : "کاهش ") + value(m, Math.abs(diff))}
              </small>
            </div>
          );
        })}
      </div>
    </section>
  );
}

import { ChartNoAxesColumn, ChevronDown } from "lucide-react";
import { speedHref, rules, type Alert } from "@/shared/speed/model";
import {
  type View,
  fa,
  address,
  when,
  short,
  value,
  phaseText,
  deviceName,
  explain,
} from "./format";
import { open } from "./SpeedToday";
const statuses = {
  waiting: "منتظر تأیید",
  unconfirmed: "تأیید نشد",
  open: "افت تأییدشده",
  improved: "بهبود مشاهده شد",
};
function AlertBody({ a }: { a: Alert }) {
  if (a.metric === "crux")
    return (
      <>
        <strong>
          {statuses[a.state]} · تغییر ارزیابی کاربران واقعی از قبول به رد
        </strong>
        {a.recovered && <p>بازگشت به قبول در هفتهٔ {short(a.recovered)}</p>}
        <p>
          {a.origin ? "محدودهٔ مبدأ " + a.origin : "در سطح همین صفحه"} ·
          دوره‌های غیرهم‌پوشان
        </p>
        <bdi>{a.previous}</bdi> ← <bdi>{a.period}</bdi>
      </>
    );
  const m = a.metric;
  return (
    <>
      <strong>
        {statuses[a.state]} ·{" "}
        {m === "score" ? "امتیاز عملکرد" : m.toUpperCase()}
      </strong>
      <p>
        میانهٔ قبلی {value(m, a.base)} · نتیجهٔ هفته {value(m, a.value)} ·{" "}
        {a.value > a.base ? "افزایش " : "کاهش "}
        {value(m, Math.abs(a.base - a.value))}
      </p>
      {a.confirm !== undefined && <p>تست تأییدی {value(m, a.confirm)}</p>}
      {a.state === "waiting" && (
        <p>
          تأیید مستقل حداقل پنج دقیقه بعد و در صورت وجود سهمیه انجام می‌شود.
        </p>
      )}
      {a.recovered && <p>بهبود در دو هفتهٔ متوالی تا {short(a.recovered)}</p>}
    </>
  );
}
export function Trend({ projectId, r, busy, send }: View) {
  const alerts = [...r.alerts].filter(
    (a) =>
      a.device === r.device &&
      (a.origin
        ? !!r.page && a.origin === new URL(r.page.url).origin
        : a.page === r.page?.id),
  );
  alerts.reverse();
  return (
    <section className="sp-box">
      <header>
        <h3>
          <ChartNoAxesColumn size={19} aria-hidden />
          روند هشت هفتهٔ اخیر
        </h3>
        <span>{deviceName(r.device)} · امتیاز از ۱۰۰</span>
      </header>
      <ol className="sp-chart" aria-label="امتیاز هفتگی به ترتیب زمان">
        {r.trend.map((w, i) => (
          <li key={w.date} title={short(w.date)}>
            <strong>{w.score == null ? "—" : fa(w.score)}</strong>
            <div>
              <span style={{ height: (w.score ?? 0) + "%" }} />
            </div>
            <small>{fa(i + 1)}</small>
          </li>
        ))}
      </ol>
      {!alerts.length && (
        <p className="sp-muted">
          {r.trend.slice(-5, -1).filter((w) => w.score != null).length < 2
            ? "در حال جمع‌آوری سابقه برای مقایسه"
            : "افت تأییدشده‌ای ثبت نشده است."}
        </p>
      )}
      {alerts.map((a) => (
        <article className="sp-note" key={a.id}>
          <AlertBody a={a} />
          <p>
            {deviceName(a.device)} · {when(a.at)}
          </p>
          <div className="sp-flex">
            <a
              className="sp-link"
              href={speedHref(projectId, a.page, a.device, a.reading)}
            >
              مشاهدهٔ شاهد
            </a>
            <a
              className="sp-link"
              href={"/p/" + projectId + "/recommendations#seo-skill-results"}
            >
              اقدام‌های امروز
            </a>
            {a.seen ? (
              <span>
                {a.state === "open" ? "خوانده شد · هنوز باز است" : "خوانده شد"}
              </span>
            ) : (
              r.canManage && (
                <button
                  type="button"
                  className="btn"
                  disabled={busy}
                  onClick={() => send({ op: "seen", id: a.id })}
                >
                  علامت‌گذاری به‌عنوان خوانده‌شده
                </button>
              )
            )}
          </div>
        </article>
      ))}
      <details>
        <summary>
          جزئیات هفته‌ها <ChevronDown size={17} aria-hidden />
        </summary>
        <ol className="sp-list">
          {r.trend.map((w, i) => (
            <li key={w.date}>
              <span>
                {fa(i + 1)} · {short(w.date)} ·{" "}
                {w.phase ? phaseText[w.phase] : "بدون نمونه"}
              </span>
              {w.id && r.page && (
                <a
                  className="sp-link"
                  href={speedHref(projectId, r.page.id, r.device, w.id)}
                >
                  امتیاز {value("score", w.score)} · LCP {value("lcp", w.lcp)} ·
                  CLS {value("cls", w.cls)}
                </a>
              )}
            </li>
          ))}
        </ol>
      </details>
    </section>
  );
}
export function RoundReport({ projectId, r, busy, send }: View) {
  const w = r.weekly;
  if (!w) return null;
  const complete = r.report.filter((x) => x.phase === "complete").length;
  const incomplete = r.report.length - complete;
  const remaining = w.slots.length + w.confirm.length - r.report.length;
  const skipped = r.report.filter(
    (x) =>
      x.issue &&
      ["quota", "credit", "blocked", "cancelled", "expired"].includes(
        x.issue.code,
      ),
  ).length;
  return (
    <details className="sp-box">
      <summary>
        <strong>گزارش هفتهٔ اخیر</strong>
        <span>{fa(r.groups.length)} مشکل مشترک</span>
        <ChevronDown size={17} aria-hidden />
      </summary>
      <p>
        {when(w.at)} · {fa(w.pages.length)} صفحهٔ یکتا · {fa(complete)} تست کامل
        · {fa(incomplete)} ناقص یا ناموفق · {fa(skipped)} ردشده ·{" "}
        {fa(remaining)} در انتظار
      </p>
      <p>
        {fa(
          r.alerts.filter(
            (a) => a.week === w.week && ["open", "improved"].includes(a.state),
          ).length,
        )}{" "}
        هشدار جدید · {fa(r.alerts.filter((a) => a.recovered === w.week).length)}{" "}
        بهبود · کسر از شارژ اکانت{" "}
        {fa(r.report.reduce((n, x) => n + (x.charged ?? 0), 0))} اعتبار
      </p>
      <p className="sp-muted">{w.note}</p>
      <ul className="sp-list">
        {w.pages.map((p) => (
          <li key={p.id}>
            <div>
              <bdi>{address(p.url)}</bdi>
              <p className="sp-muted">
                {
                  {
                    pin: "انتخاب مدیر",
                    gsc: "کلیک جست‌وجو",
                    key: "صفحهٔ کلیدی",
                    home: "صفحهٔ اصلی",
                    audit: "نمونهٔ ممیزی",
                  }[p.why]
                }{" "}
                {p.clicks !== undefined && fa(p.clicks)}
              </p>
            </div>
            <div>
              {r.report
                .filter((x) => x.page === p.id)
                .map((x) => (
                  <div key={x.id}>
                    <a
                      className="sp-link"
                      href={speedHref(projectId, p.id, x.device, x.id)}
                    >
                      {deviceName(x.device)} ·{" "}
                      {w.confirm.includes(x.id) ? "تأییدی · " : ""}
                      {phaseText[x.phase]}
                    </a>
                    {x.issue && <p>{explain(x.issue)}</p>}
                  </div>
                ))}
            </div>
          </li>
        ))}
      </ul>
      {r.groups.map((g) => {
        const first = g.items[0],
          f = first.finding;
        const done = g.items.every((i) =>
          r.actions.some(
            (a) =>
              open(a) &&
              a.speed.page === i.page.id &&
              a.speed.device === i.device &&
              a.speed.finding === i.finding.id,
          ),
        );
        return (
          <article key={first.shot + f.id} className="sp-note">
            <strong>
              {rules[f.rule][0]} · {deviceName(first.device)}
            </strong>
            <p>
              {fa(g.items.length)} صفحه{" "}
              {first.page.template ? (
                <>
                  از {fa(g.total)} صفحهٔ بررسی‌شده با الگوی{" "}
                  <bdi>{first.page.template}</bdi>
                </>
              ) : (
                "با منبع مشترک"
              )}
            </p>
            <bdi dir="ltr" className="sp-file">
              {f.resource}
            </bdi>
            {g.items.map((i) => (
              <p key={i.shot}>
                <a
                  className="sp-link"
                  href={speedHref(
                    projectId,
                    i.page.id,
                    i.device,
                    i.shot,
                    i.finding.id,
                  )}
                >
                  <bdi>{address(i.page.url)}</bdi>
                </a>
              </p>
            ))}
            {r.canManage && (
              <button
                type="button"
                disabled={busy || done}
                className="btn btn-outline"
                onClick={() =>
                  send({
                    op: "save",
                    proof: g.items.map((i) => ({
                      shot: i.shot,
                      finding: i.finding.id,
                    })),
                  })
                }
              >
                {done ? "در اقدام‌های امروز ثبت شد" : "ثبت اقدام گروهی"}
              </button>
            )}
          </article>
        );
      })}
    </details>
  );
}

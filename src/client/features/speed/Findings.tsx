import { Plus, ChevronDown } from "lucide-react";
import { rules, speedHref } from "@/shared/speed/model";
import { type View, fa, deviceName, when } from "./format";
import { TaskActions, open } from "./SpeedToday";
export function Findings({
  projectId,
  r,
  send,
  busy,
  focus,
}: { focus?: string } & View) {
  const shot = r.current,
    lab = shot?.lab;
  if (!lab || !shot) return null;
  const actions = r.actions.filter(
    (a) => a.speed.page === r.page?.id && a.speed.device === r.device,
  );
  const rest = actions.filter(
    (a) => open(a) && !lab.findings.some((f) => f.id === a.speed.finding),
  );
  return (
    <section className="sp-issues">
      <header>
        <h3>
          مشکلات قابل پیگیری <span>({fa(lab.findings.length)})</span>
        </h3>
        {r.audit && (
          <a
            className="sp-link"
            href={
              "/p/" +
              projectId +
              "/audit?tab=issues&auditId=" +
              encodeURIComponent(lab.audit ?? r.audit)
            }
          >
            مشاهدهٔ ممیزی
          </a>
        )}
      </header>
      {!lab.findings.length && (
        <p className="sp-box">
          {lab.engine === "audit"
            ? "گزارش ذخیره‌شده جزئیات کافی ندارد. برای دریافت شاهد، بررسی جزئیات را اجرا کنید."
            : "شاهد کافی برای پیشنهاد قطعی پیدا نشد. موارد نامشخص نیاز به بررسی دارند."}
        </p>
      )}
      {lab.findings.map((f, i) => {
        const [title, metric, fix, check] = rules[f.rule];
        const task = actions.find((a) => a.speed.finding === f.id && open(a));
        return (
          <details
            key={f.id + shot.id}
            className="sp-box"
            open={focus ? focus === f.id : i === 0}
          >
            <summary>
              <span
                className="sp-status"
                data-grade={f.priority === 2 ? "نیازمند بهبود" : ""}
              >
                {f.priority === 2 ? "اولویت بالا" : "متوسط"}
              </span>
              <strong>{title}</strong>
              <bdi>{metric}</bdi>
              <ChevronDown size={17} aria-hidden />
            </summary>
            <dl className="sp-proof">
              <div>
                <dt>شاهد</dt>
                <dd>
                  {f.proof}
                  <bdi className="sp-file" dir="ltr">
                    {f.resource}
                  </bdi>
                  {f.bytes !== null && f.bytes > 0 && (
                    <span>برآورد کاهش حجم {fa(f.bytes)} بایت </span>
                  )}
                  {f.ms !== null && f.ms > 0 && (
                    <span>برآورد کاهش زمان {fa(f.ms)} میلی‌ثانیه</span>
                  )}
                  <p className="sp-muted">
                    <bdi>{f.auditKey}</bdi> · {deviceName(r.device)} ·{" "}
                    {when(lab.at)}
                  </p>
                </dd>
              </div>
              <div>
                <dt>راه‌حل</dt>
                <dd>{fix}</dd>
              </div>
              <div>
                <dt>روش تأیید</dt>
                <dd>{check}</dd>
              </div>
            </dl>
            {task ? (
              <TaskActions
                task={task}
                manage={r.canManage}
                send={send}
                busy={busy}
              />
            ) : (
              r.canManage && (
                <button
                  type="button"
                  className="btn btn-outline btn-primary"
                  disabled={busy}
                  onClick={() =>
                    send({
                      op: "save",
                      proof: [{ shot: shot.id, finding: f.id }],
                      archive:
                        lab.engine === "audit"
                          ? { page: shot.page.id, device: r.device }
                          : undefined,
                    })
                  }
                >
                  <Plus size={17} aria-hidden />
                  افزودن به اقدام‌های امروز
                </button>
              )
            )}
          </details>
        );
      })}
      {rest.map((a) => (
        <div key={a.id} className="sp-box">
          <strong>{a.title}</strong>
          <a
            className="sp-link ms-3"
            href={speedHref(
              projectId,
              a.speed.page,
              r.device,
              a.speed.proof[0],
              a.speed.finding,
            )}
          >
            شاهد اولیه
          </a>
          <TaskActions task={a} manage={r.canManage} send={send} busy={busy} />
        </div>
      ))}
    </section>
  );
}

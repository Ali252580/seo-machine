import { orderedIssues } from "@/shared/speed/diagnosis";
import { type Report, fa, when, phaseText, explain } from "./format";
function Notice({ r }: { r: Report }) {
  const j = r.job,
    l = r.last;
  return (
    <div role="status" aria-live="polite">
      {j && (
        <p className="sp-note">
          {j.kind === "confirm"
            ? "بررسی تأییدی"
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
          <strong>
            {l.quick ? "بررسی پاسخ سرور" : "بررسی با PageSpeed"} ·{" "}
            {l.phase === "partial" &&
            l.lab?.engine === "psi" &&
            l.fieldError?.code === "missing"
              ? "موفق · دادهٔ کاربران Chrome کافی نیست"
              : phaseText[l.phase]}
          </strong>{" "}
          · {when(l.at)}
          {l.cached
            ? " · استفاده از کش"
            : l.charged !== undefined
              ? " · کسر از شارژ اکانت " + fa(l.charged) + " اعتبار"
              : null}
          {l.labError && (
            <p>
              {l.quick ? "بررسی پاسخ سرور" : "PageSpeed"} ·{" "}
              {explain(l.labError)}
            </p>
          )}
          {l.fieldError && r.field && <p>CrUX · {explain(l.fieldError)}</p>}
          {((l.labError && r.current?.lab) || (l.fieldError && r.field)) && (
            <p>آخرین نتیجهٔ موفق هر منبع با تاریخ خودش نمایش داده می‌شود.</p>
          )}
        </div>
      )}
    </div>
  );
}

export function SpeedStatus({ r }: { r: Report }) {
  const issues = r.current?.lab ? orderedIssues(r.current.lab).length : 0;
  return (
    <div className="sp-flex justify-between">
      <Notice r={r} />
      {issues > 0 && (
        <button
          type="button"
          className="btn btn-outline min-h-11 text-primary"
          onClick={() => {
            const region = document.getElementById("speed-findings");
            region?.focus({ preventScroll: true });
            region?.scrollIntoView({ block: "start" });
          }}
        >
          راهکار رفع {fa(issues)} مشکل
        </button>
      )}
    </div>
  );
}

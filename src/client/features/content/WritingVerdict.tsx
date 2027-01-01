import { claimLedger, labels } from "@/shared/articleEvidence";
import { grade } from "@/shared/liveWriting";
import type { Saved } from "./ReportDetails";
export function WritingVerdict({
  saved,
  content,
}: {
  saved: Saved;
  content: string;
}) {
  const report = saved.answer.result;
  return (
    <>
      {" "}
      <strong>
        نتیجهٔ نقد متن تولیدشده ·{" "}
        {report.verdict === "block"
          ? "تأیید مسدود است"
          : report.verdict === "revise"
            ? "نیازمند ویرایش"
            : "در انتظار بازبینی انسانی"}
      </strong>
      <p>
        مصرف این اجرا · {saved.answer.credits.toLocaleString("fa-IR")} اعتبار
      </p>
      {report.automation && (
        <div role="status" className="text-sm">
          {report.automation.changed.length > 0 && (
            <p>
              اصلاح خودکار در{" "}
              {report.automation.changed.length.toLocaleString("fa-IR")} بخش
              اعمال شد.
            </p>
          )}
          {report.automation.status === "improved" && (
            <p>نسخهٔ اصلاح‌شده در بررسی دوباره نتیجهٔ بهتری داشت.</p>
          )}
          {report.automation.status === "retained" && (
            <p>بهبود بازنویسی تأیید نشد. نسخهٔ پیش از بازنویسی حفظ شد.</p>
          )}
          {report.automation.status === "budget" && (
            <p>برای حفظ سقف اعتبار، بازنویسی اضافه انجام نشد.</p>
          )}
        </div>
      )}
      {saved.plan && (
        <details>
          <summary className="cursor-pointer font-semibold">
            ادعاها و شواهد هر بخش
          </summary>
          {claimLedger(
            report.draft,
            saved.references ?? [],
            report.findings,
          ).map((c) => {
            const check = report.ledger?.find((row) => row.quote === c.id);
            return (
              <details className="py-1" key={c.id}>
                <summary className="cursor-pointer break-words">
                  <bdi>{c.id}</bdi> ·{" "}
                  {check?.status === "verified"
                    ? "تطبیق با شاهد"
                    : labels[check?.status ?? c.status]}{" "}
                  · {c.summary.slice(0, 50)}
                </summary>
                <p>{c.summary}</p>
                <p>{check?.reason ?? "تطبیق مستقل این جمله ثبت نشده است."}</p>
                {c.evidence
                  .filter((s) => !check || check.evidenceIds.includes(s.id))
                  .map((s) => (
                    <div key={s.id}>
                      <a
                        className="link"
                        href={s.url}
                        target="_blank"
                        rel="noreferrer"
                      >
                        {s.id} · {new URL(s.url).hostname}
                      </a>{" "}
                      · {new Date(s.at).toLocaleDateString("fa-IR")} ·{" "}
                      {s.scope || "دامنهٔ کاربرد نامشخص"}
                      <p dir="auto">{s.excerpt}</p>
                    </div>
                  ))}
              </details>
            );
          })}
        </details>
      )}
      {report.reviews.map((review, i) => (
        <details key={i} open={i === 0}>
          <summary className="cursor-pointer font-semibold">
            {i ? "داور تخصصی" : "منتقد مستقل"} ·{" "}
            {report.findings.some(
              (f) => f.severity === "block" && f.rule !== "expert",
            )
              ? "امتیاز به دلیل ایراد اساسی قابل اتکا نیست"
              : review.ratings.length === 6
                ? grade(review.ratings).toLocaleString("fa-IR") + " از ۱۰۰"
                : "ناقص"}
          </summary>
          {review.ratings.map((r, j) => (
            <div className="py-2 border-b border-base-300" key={j}>
              <b>
                {r.axis} · {Number(r.score).toLocaleString("fa-IR")} از ۵
              </b>{" "}
              <span>
                {r.block} «{r.quote}»
              </span>
              <p>{r.reason}</p>
            </div>
          ))}
        </details>
      ))}
      {!report.reviews.length && <p>نمرهٔ معتبر شش‌محوره ثبت نشده است.</p>}
      <p>متای متن تولیدشده · {report.draft.meta}</p>
      {saved.html !== content && (
        <p>نقد مربوط به نسخهٔ تولیدشده است و متن فعلی با آن تفاوت دارد.</p>
      )}
      {report.uncertain && (
        <p>نقد کامل یا قابل تطبیق نیست. بازبینی دستی لازم است.</p>
      )}
      {report.findings.map((f, i) => (
        <div key={i} className="border-s-2 border-warning ps-3">
          <strong>
            {f.block} · «{f.quote}»
          </strong>
          <p>{f.reason}</p>
          {f.suggestedPatch && (
            <p className="text-sm">پیشنهاد اصلاح · {f.suggestedPatch}</p>
          )}
          {f.evidenceIds?.length ? (
            <p>مدرک · {f.evidenceIds.join("، ")}</p>
          ) : null}
        </div>
      ))}
      <p>
        تصمیم انتشار ·{" "}
        {report.gate === "human_review"
          ? "در انتظار تأیید انسانی"
          : report.gate === "expert_review"
            ? "نیازمند متخصص"
            : report.verdict === "block"
              ? "مسدود"
              : "نیازمند بازبینی"}
      </p>
    </>
  );
}

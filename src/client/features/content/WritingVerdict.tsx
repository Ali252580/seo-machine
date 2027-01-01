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

import type { Prepared } from "./EditorialPlan";
import { patterns, reference } from "@/shared/editorial";
import type { Reading } from "./researchQueries";
export function PlanSources({
  prepared,
  approve,
}: {
  prepared: Prepared;
  approve: () => void;
}) {
  return (
    <div className="rounded-lg bg-base-200 p-3">
      <strong>طرح تأیید شد · {patterns[prepared.plan.intent][0]}</strong>
      <p>
        {prepared.plan.outline.length} زیرعنوان و {prepared.sources.length} منبع
      </p>
      <div className="flex flex-wrap gap-x-3">
        {prepared.sources.map((s) => (
          <a
            className="link break-all"
            key={s.url}
            href={s.url}
            target="_blank"
            rel="noopener noreferrer"
          >
            <bdi>{new URL(s.url).hostname}</bdi>
            {s.proof ? "" : " (یادداشت دستی)"}
          </a>
        ))}
      </div>
      <button className="btn btn-sm" type="button" onClick={() => approve()}>
        ویرایش طرح
      </button>
    </div>
  );
}
export function ReadStatus({
  read,
}: {
  read: { isError: boolean; data?: Reading };
}) {
  if (read.isError)
    return (
      <p role="status">
        خواندن منابع انجام نشد. نشانی‌ها و اتصال را بررسی کنید.
      </p>
    );
  if (!read.data) return null;
  const count = read.data.references.filter(
    (r) => reference.safeParse(r.editorial).success,
  ).length;
  return (
    <p role="status">
      {count
        ? count.toLocaleString("fa-IR") +
          " منبع از " +
          read.data.attempted.toLocaleString("fa-IR") +
          " صفحهٔ بررسی‌شده قابل استفاده است."
        : "از این نشانی‌ها متن مرتبطی تأیید نشد. برای منبع خارجی، معادل موضوع را به زبان منبع وارد کنید."}
    </p>
  );
}

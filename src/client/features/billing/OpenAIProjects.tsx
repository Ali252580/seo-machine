import { formatPersianDate } from "@/shared/format";
import type { openAIProjects } from "@/server/billing/openAIProjects";
export function OpenAIProjects({
  rows,
  rate,
}: {
  rows: ReturnType<typeof openAIProjects>;
  rate: number | null;
}) {
  return (
    <details className="rounded-xl border border-base-300 p-4">
      <summary className="font-semibold cursor-pointer">
        مصرف هوش مصنوعی به تفکیک پروژه در بازهٔ انتخابی
      </summary>
      {!rows.length ? (
        <p className="mt-2 text-sm">
          در این بازه هزینه‌ای برای پردازش ثبت نشده است.
        </p>
      ) : (
        <div className="mt-3 space-y-3">
          {rows.map((r) => (
            <div
              key={r.id}
              className="flex flex-wrap gap-3 justify-between border-t border-base-200 pt-3 text-sm"
            >
              <div className="min-w-0">
                <strong className="break-all">{r.name}</strong>{" "}
                <bdi>{r.domain}</bdi>
                <p className="text-xs">
                  آخرین مصرف{" "}
                  {formatPersianDate(r.last, { dateStyle: "medium" })}
                </p>
              </div>
              <div>
                {r.calls.toLocaleString("fa")} رکورد مصرف ·{" "}
                {r.credits.toLocaleString("fa")} اعتبار کسرشده
              </div>
              <div>
                هزینهٔ سرویس{" "}
                <bdi dir="ltr">$ {(r.micros / 1000000).toFixed(6)}</bdi>
                {rate !== null && (
                  <>
                    {" "}
                    · حدود{" "}
                    {Math.round((r.micros * rate) / 1000000).toLocaleString(
                      "fa",
                    )}{" "}
                    ریال
                  </>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </details>
  );
}

import { scopeLabel, type scopeMeta } from "@/shared/searchViews";
import { formatPersianDate } from "@/shared/format";
export function ScopeNote({ scope }: { scope: ReturnType<typeof scopeMeta> }) {
  return (
    <details className="min-w-0 text-xs leading-6 text-base-content/80 [overflow-wrap:anywhere]">
      <summary className="cursor-pointer py-1">
        {scopeLabel(scope)} · {formatPersianDate(scope.start)} تا{" "}
        {formatPersianDate(scope.end)}
      </summary>
      <p>
        سرچ کنسول · <bdi>{scope.property}</bdi> · روزها به وقت اقیانوس آرام ·
        دریافت{" "}
        {formatPersianDate(scope.fetchedAt, {
          dateStyle: "short",
          timeStyle: "short",
        })}
      </p>
      <p>
        {scope.received.toLocaleString("fa")} ردیف عبارت و صفحه در این نمونه{" "}
        {scope.truncated ? "· سقف دریافت پر شد." : ""} غیبت یک عبارت به معنی صفر
        بودن نمایش نیست.
      </p>
    </details>
  );
}

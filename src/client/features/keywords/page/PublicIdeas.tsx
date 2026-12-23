import { useRef, useState } from "react";
import { getPublicIdeas } from "@/serverFunctions/keywords";
import { IntentBadge } from "@/client/features/keywords/components/IntentBadge";

type Props = { projectId: string; terms: string[] };
export function PublicIdeas({ projectId, terms }: Props) {
  if (!terms.length) return null;
  if (terms.length > 10 || terms.some((t) => t.trim().length > 100))
    return (
      <p className="text-xs p-2">
        برای تحلیل رایگان، حداکثر ۱۰ عبارت تا ۱۰۰ نویسه انتخاب کنید.
      </p>
    );
  return (
    <Analysis
      key={JSON.stringify([projectId, terms])}
      projectId={projectId}
      terms={terms}
    />
  );
}
function Analysis({ projectId, terms }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [pending, setPending] = useState(false);
  const [result, setResult] =
    useState<Awaited<ReturnType<typeof getPublicIdeas>>>();
  async function run() {
    if (pending) return;
    setPending(true);
    try {
      setResult(await getPublicIdeas({ data: { projectId, terms } }));
    } catch {
      setResult({ status: "unavailable", items: [] });
    } finally {
      setPending(false);
    }
  }
  return (
    <div className="shrink-0 p-1 text-start">
      <button
        type="button"
        className="btn btn-sm btn-outline btn-primary min-h-11"
        onClick={() => dialog.current?.showModal()}
      >
        تحلیل هدف و گروه‌بندی با هوش مصنوعی
      </button>
      <dialog
        className="modal"
        aria-label="تحلیل عبارت‌های انتخابی"
        ref={dialog}
      >
        <div
          className="modal-box space-y-4 text-start whitespace-normal"
          dir="rtl"
        >
          <h2 className="font-bold">تحلیل عبارت‌های انتخابی</h2>
          <p className="text-sm leading-6">
            با زدن دکمهٔ ارسال، فقط عبارت‌های زیر به سرویس Kilo و مدل رایگان
            منتخب آن فرستاده می‌شوند. عبارت محرمانه انتخاب نکنید. ممکن است
            ارائه‌دهنده متن را ذخیره کند. این سرویس محدودیت درخواست دارد.
          </p>
          <div className="flex flex-wrap gap-2">
            {terms.map((t, i) => (
              <bdi
                key={i}
                className="rounded-lg bg-base-200 p-2 text-sm [overflow-wrap:anywhere]"
              >
                {t}
              </bdi>
            ))}
          </div>
          <div aria-live="polite" className="space-y-3 text-sm">
            {pending ? (
              "در حال تحلیل…"
            ) : result?.status === "ok" ? (
              <>
                <p>پیشنهاد مدل برای عنوان و هدف هر صفحه</p>
                {result.items.map((row, i) => (
                  <div
                    key={i}
                    className="rounded-lg border border-base-300 p-3 space-y-2 [overflow-wrap:anywhere]"
                  >
                    <div className="flex flex-wrap justify-between gap-2">
                      <strong>{row.topic}</strong>
                      <IntentBadge intent={row.intent} />
                    </div>
                    <p>{row.title}</p>
                    <p className="text-xs leading-6">
                      {row.keywords.join("، ")}
                    </p>
                  </div>
                ))}
              </>
            ) : result?.status === "limited" ? (
              "سهمیهٔ موقت سرویس تمام شده است. بعداً دوباره امتحان کنید."
            ) : result ? (
              "پاسخ معتبری دریافت نشد. دوباره امتحان کنید."
            ) : null}
          </div>
          <div className="modal-action flex-wrap gap-2">
            {result?.status !== "ok" && (
              <button
                type="button"
                className="btn btn-primary"
                disabled={pending}
                onClick={() => void run()}
              >
                ارسال به Kilo
              </button>
            )}
            <button
              type="button"
              className="btn"
              onClick={() => dialog.current?.close()}
            >
              بستن
            </button>
          </div>
        </div>
      </dialog>
    </div>
  );
}

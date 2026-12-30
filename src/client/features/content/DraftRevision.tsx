import { useMutation } from "@tanstack/react-query";
import { previewDraft, reviseDraft } from "@/serverFunctions/draftRevision";
export function DraftRevision({
  projectId,
  id,
  kind,
  title,
  content,
}: {
  projectId: string;
  id: number;
  kind: "post" | "page";
  title: string;
  content: string;
}) {
  const ref = { projectId, id, kind };
  const preview = useMutation({
    mutationFn: () => previewDraft({ data: ref }),
  });
  const update = useMutation({
    mutationFn: () =>
      reviseDraft({
        data: {
          ...ref,
          approved: true,
          expected: preview.data!.expected,
          edit: { type: "edit", title, content },
        },
      }),
  });
  const rollback = useMutation({
    mutationFn: () =>
      reviseDraft({
        data: {
          ...ref,
          approved: true,
          expected: update.data!.expected,
          edit: { type: "rollback", backup: update.data!.backup },
        },
      }),
  });
  return (
    <details className="text-sm space-y-3">
      <summary className="cursor-pointer">
        بازبینی تغییر متن پیش‌نویس وردپرس
      </summary>
      {!update.data && (
        <button
          className="btn btn-outline"
          disabled={preview.isPending}
          onClick={() => preview.mutate()}
        >
          مقایسه با نسخهٔ وردپرس
        </button>
      )}
      {preview.data && !update.data && (
        <>
          <div className="grid gap-3 md:grid-cols-2">
            {[
              ["نسخهٔ وردپرس", preview.data.title, preview.data.content],
              ["متن جایگزین", title, content],
            ].map(([label, t, body]) => (
              <div key={label}>
                <strong>
                  {label} · {t}
                </strong>
                <pre className="max-h-60 overflow-auto whitespace-pre-wrap">
                  {body}
                </pre>
              </div>
            ))}
          </div>
          <button
            className="btn btn-primary"
            disabled={update.isPending || preview.isPending}
            onClick={() => {
              if (
                window.confirm(
                  "عنوان و متن این پیش‌نویس جایگزین و نسخهٔ قبلی ذخیره شود؟",
                )
              )
                update.mutate();
            }}
          >
            تأیید جایگزینی پیش‌نویس
          </button>
        </>
      )}
      {update.data && !rollback.data && (
        <button
          className="btn btn-outline"
          disabled={rollback.isPending}
          onClick={() => {
            if (window.confirm("عنوان و متن پیش‌نویس به نسخهٔ قبلی بازگردد؟"))
              rollback.mutate();
          }}
        >
          بازگردانی نسخهٔ قبلی
        </button>
      )}
      {rollback.data && <p role="status">نسخهٔ قبلی بازگردانده شد.</p>}
      {(preview.error || update.error || rollback.error) && (
        <p role="alert">
          نسخه یا دسترسی را دوباره بررسی کنید. اگر پاسخ قطع شد وضعیت را در
          وردپرس ببینید.
        </p>
      )}
    </details>
  );
}

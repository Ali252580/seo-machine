import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { articleChecklist } from "@/shared/articleChecklist";
import { getProjectContext } from "@/serverFunctions/projectContext";
import { PROSE_MAX_CHARS } from "@/types/schemas/projectContext";
import {
  projectContextQueryKey,
  useContextUpdate,
} from "../projects/project-context/shared";

export function ArticlePreferences({ projectId }: { projectId: string }) {
  const [open, setOpen] = useState(false);
  const [edit, setEdit] = useState<{ base: string; text: string }>();
  const context = useQuery({
    queryKey: projectContextQueryKey(projectId),
    queryFn: () => getProjectContext({ data: { projectId } }),
    enabled: open,
    staleTime: 0,
  });
  const update = useContextUpdate(projectId);
  const saved =
    context.data?.sections.find((s) => s.key === "writing_preferences")
      ?.content ?? "";
  const conflict = edit && edit.base !== saved;
  return (
    <details
      className="rounded-lg border border-base-300 p-3 text-sm"
      onToggle={(e) => setOpen(e.currentTarget.open)}
    >
      <summary className="cursor-pointer font-medium">
        چک‌لیست نگارش و بازخورد برای مقاله‌های بعدی
      </summary>
      <ol className="mt-3 list-decimal space-y-1 ps-5 leading-6 text-base-content/80">
        {articleChecklist.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ol>
      {context.isError ? (
        <button
          type="button"
          className="btn btn-sm mt-2"
          onClick={() => void context.refetch()}
        >
          دریافت دوبارهٔ تنظیمات
        </button>
      ) : context.data ? (
        <div className="mt-3 space-y-2 border-t border-base-300 pt-3">
          <label className="grid gap-1">
            ترجیحات نگارش این پروژه
            <textarea
              className="textarea w-full leading-6"
              rows={3}
              maxLength={PROSE_MAX_CHARS}
              placeholder="مثلاً برای مشتریان تازه‌کار بنویس و در پایان یک تمرین کوتاه پیشنهاد بده."
              disabled={update.isPending}
              value={edit?.text ?? saved}
              onChange={(e) =>
                setEdit({ base: edit?.base ?? saved, text: e.target.value })
              }
            />
          </label>
          <p className="text-xs leading-5">
            این بازخورد برای همهٔ اعضای پروژه ذخیره می‌شود و در نگارش‌های بعدی
            همین سایت به کار می‌رود.
          </p>
          {conflict && (
            <p role="alert">
              تنظیمات تغییر کرده است. قبل از ادامه، متن تازه را بررسی کنید.
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className="btn btn-sm btn-primary"
              disabled={
                !edit ||
                conflict ||
                context.isFetching ||
                update.isPending ||
                edit.text.trim() === saved
              }
              onClick={() =>
                edit &&
                update.mutate(
                  [
                    {
                      section: "writing_preferences",
                      content: edit.text.trim(),
                    },
                  ],
                  { onSuccess: () => setEdit(undefined) },
                )
              }
            >
              {update.isPending ? "در حال ذخیره…" : "ذخیره برای این پروژه"}
            </button>
            {edit && (
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                disabled={update.isPending}
                onClick={() => setEdit(undefined)}
              >
                بازگشت به متن ذخیره‌شده
              </button>
            )}
          </div>
          {update.isSuccess && !edit && (
            <p role="status">ترجیحات نگارش ذخیره شد.</p>
          )}
        </div>
      ) : (
        <p role="status">در حال دریافت تنظیمات…</p>
      )}
    </details>
  );
}

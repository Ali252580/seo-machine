import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { BrainCircuit } from "lucide-react";
import { getBrain, saveBrain } from "@/serverFunctions/projectBrain";
import { getStandardErrorMessage } from "@/client/lib/error-messages";

function useBrain(projectId: string, keyword: string) {
  return useQuery({
    queryKey: ["semanticBrain", projectId, keyword],
    queryFn: () => getBrain({ data: { projectId, keyword } }),
    staleTime: 60000,
    retry: false,
  });
}
export function BrainMatches({
  projectId,
  keyword,
}: {
  projectId: string;
  keyword: string;
}) {
  const result = useBrain(projectId, keyword.slice(0, 180));
  const data = result.data;
  if (!data?.updated || !keyword) return null;
  return (
    <div className="space-y-2 text-sm" aria-live="polite">
      <div className="font-medium">
        پیشنهادهای حافظهٔ پروژه برای «{keyword}»
      </div>
      {data.aliases.length > 0 && (
        <div>هم‌معنی‌های تأییدشده · {data.aliases.join("، ")}</div>
      )}
      {data.pages.slice(0, 4).map((page) => (
        <div key={page.url} className="flex items-center gap-2 min-w-0">
          <a
            href={page.url}
            target="_blank"
            rel="noopener noreferrer"
            className="link link-primary truncate"
            title={page.title}
          >
            {page.title}
          </a>
          <span className="text-xs shrink-0">
            {page.kind} · {page.semantic ? "معنایی" : "عنوان"}
          </span>
        </div>
      ))}
      {!!data.terms.length && <p>کلمات مرتبط · {data.terms.join("، ")}</p>}
      {!data.pages.length && !data.terms.length && (
        <p>در حافظهٔ فعلی تطابق کافی پیدا نشد.</p>
      )}
    </div>
  );
}
export function ProjectBrainPanel({ projectId }: { projectId: string }) {
  const query = useBrain(projectId, "");
  const client = useQueryClient();
  const [rules, setRules] = useState<string>();
  const [q, setQ] = useState("");
  const [term, setTerm] = useState("");
  const [confirm, setConfirm] = useState(false);
  const data = query.data;
  const save = useMutation({
    retry: false,
    mutationFn: (mode: "index" | "rules" | "clear") =>
      saveBrain({
        data: {
          projectId,
          mode,
          version: data?.updated ?? "",
          rules: rules ?? data?.rules ?? "",
        },
      }),
    onSuccess: async (next) => {
      client.setQueryData(["semanticBrain", projectId, ""], {
        ...data,
        ...next,
      });
      setRules(undefined);
      setConfirm(false);
      await Promise.all([
        client.invalidateQueries({ queryKey: ["semanticBrain", projectId] }),
        client.invalidateQueries({
          queryKey: ["pillarAdvice", projectId],
          refetchType: "none",
        }),
        client.invalidateQueries({
          queryKey: ["topicStudy", projectId],
          refetchType: "none",
        }),
        client.invalidateQueries({ queryKey: ["billing-account"] }),
      ]);
    },
  });
  const pending = save.isPending;
  if (query.isPending) return <p role="status">در حال خواندن حافظهٔ پروژه…</p>;
  if (!data)
    return (
      <button className="btn btn-sm" onClick={() => void query.refetch()}>
        خواندن دوبارهٔ حافظهٔ پروژه
      </button>
    );
  const remaining = data.total - data.indexed;
  return (
    <section
      className="rounded-2xl border border-primary/25 p-4 space-y-3 text-sm bg-base-100"
      dir="rtl"
    >
      <div className="flex items-center gap-2 flex-wrap">
        <BrainCircuit className="text-primary size-5" />
        <h2 className="font-bold text-base">مغز اختصاصی پروژه</h2>
        <bdi className="text-xs text-base-content/70">{data.domain}</bdi>
      </div>
      {data.total > 0 && (
        <div className="space-y-2">
          <div className="flex flex-wrap gap-3">
            <span>{data.pages.toLocaleString("fa")} صفحه</span>
            <span>{data.keywords.toLocaleString("fa")} عبارت</span>
            <span>{data.indexed.toLocaleString("fa")} مورد پردازش شده</span>
          </div>
          <progress
            className="progress progress-primary w-full"
            aria-label="پیشرفت ساخت حافظه"
            value={data.indexed}
            max={data.total}
          />
          <form
            className="flex flex-wrap gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              setTerm(q.trim());
            }}
          >
            <input
              aria-label="جست‌وجو در حافظه"
              placeholder="عبارت یا عنوان صفحه"
              value={q}
              maxLength={180}
              onChange={(e) => setQ(e.target.value)}
              className="input input-bordered flex-1 min-w-36"
            />
            <button className="btn btn-outline" disabled={!q.trim()}>
              جست‌وجو در حافظه
            </button>
          </form>
          <div className="flex flex-wrap gap-2">
            {data.examples.slice(0, 3).map((title, i) => (
              <button
                type="button"
                className="link text-xs truncate max-w-full"
                key={i}
                onClick={() => {
                  setQ(title);
                  setTerm(title);
                }}
              >
                {title}
              </button>
            ))}
          </div>
          {term && <BrainMatches projectId={projectId} keyword={term} />}
        </div>
      )}
      {data.canEdit && data.domain && (
        <>
          <div className="flex flex-wrap gap-2 items-center">
            <button
              type="button"
              className="btn btn-primary btn-sm"
              disabled={pending}
              onClick={() => save.mutate("index")}
            >
              {!data.total
                ? "ساخت حافظه با OpenAI"
                : remaining
                  ? "ادامهٔ پردازش با OpenAI"
                  : "به‌روزرسانی حافظه"}
            </button>
            <span className="text-xs">
              {remaining > 0 &&
                remaining.toLocaleString("fa") + " مورد باقی‌مانده · "}
              حداکثر ۱ اعتبار در هر نوبت
            </span>
          </div>
          <p className="text-xs text-base-content/75">
            عنوان‌ها، واژه‌های صفحات و کلمات ذخیره‌شدهٔ تازه یا تغییرکرده برای
            پردازش به OpenAI ارسال می‌شوند. جست‌وجو در حافظه رایگان است.
          </p>
          <details>
            <summary className="cursor-pointer">
              واژه‌های هم‌معنی این سایت
            </summary>
            <label className="block my-2">
              هر گروه در یک خط، با علامت = بین عبارت‌ها
              <textarea
                disabled={pending}
                className="textarea textarea-bordered w-full mt-2"
                rows={3}
                maxLength={2000}
                value={rules ?? data.rules}
                onChange={(e) => setRules(e.target.value)}
              />
            </label>
            <button
              className="btn btn-sm"
              disabled={pending || rules === undefined}
              onClick={() => save.mutate("rules")}
            >
              ذخیرهٔ واژه‌ها
            </button>
          </details>
        </>
      )}
      {pending && (
        <p role="status">
          <span className="loading loading-spinner loading-sm" /> در حال{" "}
          {save.variables === "index"
            ? "بررسی صفحات و ساخت حافظه با OpenAI"
            : "ثبت تغییرات"}
          …
        </p>
      )}
      {save.error && (
        <p role="alert" className="text-error">
          {getStandardErrorMessage(save.error)}
        </p>
      )}
      {save.isSuccess && (
        <p role="status" className="text-success">
          {save.variables === "clear"
            ? "حافظه حذف شد."
            : "تغییرات حافظه ثبت شد."}
        </p>
      )}
      {data.updated && (
        <details>
          <summary className="cursor-pointer">مصرف و تنظیمات حافظه</summary>
          <p className="my-2">
            آخرین تغییر{" "}
            {new Date(data.updated).toLocaleString("fa-IR", {
              timeZone: "Asia/Tehran",
            })}{" "}
            · {data.runs.toLocaleString("fa")} درخواست ·{" "}
            {data.tokens.toLocaleString("fa")} توکن ·{" "}
            {data.credits.toLocaleString("fa")} اعتبار
          </p>
          <p>
            <bdi>{data.model}</bdi> · هزینهٔ سرویس{" "}
            {data.costUsd.toLocaleString("fa", { maximumFractionDigits: 8 })}{" "}
            دلار
          </p>
          {data.canEdit &&
            (confirm ? (
              <div className="my-2 space-x-2">
                <p>
                  نمایه و واژه‌های هم‌معنی این پروژه پاک می‌شوند. صفحات و کلمات
                  ذخیره‌شده باقی می‌مانند.
                </p>
                <button
                  disabled={pending}
                  onClick={() => save.mutate("clear")}
                  className="btn btn-error btn-sm"
                >
                  تأیید حذف حافظه
                </button>
                <button
                  className="btn btn-sm"
                  onClick={() => setConfirm(false)}
                >
                  انصراف
                </button>
              </div>
            ) : (
              <button
                className="btn btn-ghost btn-sm text-error"
                onClick={() => setConfirm(true)}
              >
                حذف حافظه
              </button>
            ))}
        </details>
      )}
    </section>
  );
}

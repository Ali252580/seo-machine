import { disclosure } from "./AutomationUI";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { saveRunPolicy } from "@/serverFunctions/automation";
import { type Policy, policySchema } from "@/shared/automationPolicy";
import { automaticSkills } from "@/shared/automaticSkills";
import { tasks } from "./automationGuide";
const fields = [
  ["perRun", "هر اجرا"],
  ["daily", "روزانهٔ پروژه"],
  ["monthly", "ماهانهٔ پروژه"],
  ["organization", "ماهانهٔ سازمان"],
  ["drop", "حداقل افت کلیک"],
  ["relative", "حداقل درصد افت"],
  ["baseline", "حداقل کلیک مبنا"],
  ["maxLateness", "مهلت تأخیر به روز"],
] as const;
export function AutomationPolicyForm({
  projectId,
  policy,
  owner,
}: {
  projectId: string;
  policy: Policy;
  owner: boolean;
}) {
  const [next, set] = useState(policy);
  const client = useQueryClient();
  const save = useMutation({
    mutationFn: () => saveRunPolicy({ data: { projectId, policy: next } }),
    onSuccess: (ok) => {
      if (ok)
        void client.invalidateQueries({
          queryKey: ["projectAutomation", projectId],
        });
    },
  });
  return (
    <details className={disclosure}>
      <summary className="cursor-pointer font-semibold">
        سقف مصرف و تناوب · نسخهٔ {policy.revision.toLocaleString("fa")} ·{" "}
        {policy.mode === "shadow" ? "فقط مشاهده" : "محدودیت فعال"}
      </summary>
      <p className="my-2">
        فقط مالک می‌تواند این سیاست را برای اجرای مهارت‌ها و تحلیل هفتگی همین
        پروژه ذخیره کند. سقف‌های سازمان و پروژه با احتساب کل مصرف و رزروها در
        ماه و روز میلادی UTC سنجیده می‌شوند. در حالت محدود، صفر یعنی توقف اجرای
        پولی. تنظیمات عمومی کیف پول پابرجا هستند.
      </p>
      <fieldset disabled={!owner || save.isPending} className="space-y-3">
        <label className="flex items-center gap-2">
          <input
            type="checkbox"
            className="checkbox"
            checked={next.mode === "enforce"}
            onChange={(e) =>
              set({ ...next, mode: e.target.checked ? "enforce" : "shadow" })
            }
          />
          محدودیت را برای نوبت‌های بعدی اعمال کن
        </label>
        <div className="grid grid-cols-1 gap-3 min-[390px]:grid-cols-2 lg:grid-cols-4">
          {fields.map(([name, label]) => (
            <label
              key={name}
              className="flex flex-col gap-1 justify-between min-w-0 font-medium"
            >
              {label}
              <input
                type="number"
                className="input w-full min-h-11 bg-base-100"
                min={0}
                value={next[name]}
                onChange={(e) =>
                  set({ ...next, [name]: e.target.valueAsNumber })
                }
              />
            </label>
          ))}
        </div>
        <details>
          <summary className="cursor-pointer">
            فاصلهٔ بررسی‌های موفق به روز
          </summary>
          <div className="grid gap-3 sm:grid-cols-3">
            {automaticSkills.map(({ name }) => (
              <label
                key={name}
                className="flex flex-col gap-1 justify-between min-w-0 font-medium"
              >
                {tasks[name][0]}
                <input
                  className="input w-full min-h-11 bg-base-100"
                  type="number"
                  min={1}
                  max={365}
                  placeholder="۳۰"
                  value={next.cadence[name] ?? ""}
                  onChange={(e) =>
                    set({
                      ...next,
                      cadence: {
                        ...next.cadence,
                        [name]: e.target.value
                          ? e.target.valueAsNumber
                          : undefined,
                      },
                    })
                  }
                />
              </label>
            ))}
          </div>
          <label>
            زودترین تاریخ اجرا{" "}
            <input
              className="input w-full bg-base-100 sm:max-w-xs"
              type="date"
              value={next.notBefore?.slice(0, 10) ?? ""}
              onChange={(e) =>
                set({
                  ...next,
                  notBefore: e.target.value
                    ? e.target.value + "T00:00:00.000Z"
                    : undefined,
                })
              }
            />
          </label>
        </details>
        {owner && (
          <button
            className="btn btn-outline"
            disabled={!policySchema.safeParse(next).success || save.isPending}
            onClick={() => {
              if (
                window.confirm(
                  "سیاست جدید هزینه و زمان‌بندی را برای این پروژه تأیید می‌کنید؟",
                )
              )
                save.mutate();
            }}
          >
            تأیید و ذخیرهٔ سیاست
          </button>
        )}
      </fieldset>
      {(save.isError || save.data === false) && (
        <p role="alert">نسخه یا دسترسی تغییر کرده است. صفحه را تازه کنید.</p>
      )}
    </details>
  );
}

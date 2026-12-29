import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { setAccountAccess } from "@/serverFunctions/accountAccess";
import { featureLabels, isFeature, type Scope } from "@/shared/accountAccess";
import type { Account } from "./UserDetails";
import { LiveRankSwitch } from "./LiveRankSwitch";
export function AccountControls({ account }: { account: Account }) {
  const [confirm, setConfirm] = useState(false);
  const client = useQueryClient();
  const update = useMutation({
    mutationFn: ({ scope, enabled }: { scope: Scope; enabled: boolean }) =>
      setAccountAccess({ data: { accountId: account.id, scope, enabled } }),
    onSuccess: async () => {
      setConfirm(false);
      await client.invalidateQueries({ queryKey: ["platform-admin-billing"] });
    },
  });
  if (account.liveRankAdmin)
    return <p className="badge badge-primary badge-soft">مدیر پلتفرم</p>;
  const blocked = account.blocked ?? [];
  const disabled = blocked.includes("account");
  const features = Object.keys(featureLabels).filter(isFeature);
  return (
    <div className="space-y-3 border-t border-base-200 pt-4">
      <div className="flex items-center justify-between gap-2">
        <strong>حساب {disabled ? "غیرفعال" : "فعال"}</strong>
        {!confirm && (
          <button
            type="button"
            className={
              "btn btn-sm btn-outline " +
              (disabled ? "btn-success" : "btn-error")
            }
            disabled={update.isPending}
            onClick={() =>
              disabled
                ? update.mutate({ scope: "account", enabled: true })
                : setConfirm(true)
            }
          >
            {disabled ? "فعال‌سازی حساب" : "غیرفعال‌کردن حساب"}
          </button>
        )}
      </div>
      {confirm && (
        <div className="rounded-lg bg-error/10 p-3 space-y-3">
          <p className="leading-6 text-xs">
            دسترسی <bdi className="break-all">{account.email}</bdi> به همهٔ
            فضاهای کاری قطع می‌شود. داده‌ها، موجودی و تنظیمات دسترسی حفظ
            می‌شوند.
          </p>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className="btn btn-error btn-sm"
              disabled={update.isPending}
              onClick={() =>
                update.mutate({ scope: "account", enabled: false })
              }
            >
              تأیید غیرفعال‌سازی
            </button>
            <button
              type="button"
              className="btn btn-sm"
              disabled={update.isPending}
              onClick={() => setConfirm(false)}
            >
              انصراف
            </button>
          </div>
        </div>
      )}
      {disabled && (
        <p className="text-xs leading-6 text-base-content/70">
          تنظیمات زیر بعد از فعال‌سازی حساب اعمال می‌شوند.
        </p>
      )}
      {update.isError && (
        <span role="alert" className="text-error text-xs">
          تغییر دسترسی ذخیره نشد.
        </span>
      )}
      {update.isPending && (
        <span role="status" className="text-xs">
          در حال ذخیره…
        </span>
      )}
      <details className="rounded-xl border border-base-300 p-3">
        <summary className="cursor-pointer font-semibold">
          دسترسی قابلیت‌ها{" "}
          <span className="badge badge-ghost badge-sm">
            {(
              features.filter((f) => !blocked.includes(f)).length +
              Number(!!account.liveRankEnabled)
            ).toLocaleString("fa-IR")}{" "}
            از {(features.length + 1).toLocaleString("fa-IR")}
          </span>
        </summary>
        <p className="my-2 text-xs leading-6 text-base-content/65">
          هر تغییر خودکار ذخیره می‌شود. محدودیت‌های نقش و اشتراک همچنان
          برقرارند.
        </p>
        <fieldset
          disabled={update.isPending || confirm}
          className="divide-y divide-base-200"
        >
          {features.map((key) => (
            <label
              key={key}
              className="flex cursor-pointer items-center justify-between gap-2 py-2 text-xs"
            >
              <span>{featureLabels[key]}</span>
              <input
                type="checkbox"
                className="toggle toggle-sm toggle-primary"
                role="switch"
                checked={!blocked.includes(key)}
                onChange={(event) =>
                  update.mutate({ scope: key, enabled: event.target.checked })
                }
              />
            </label>
          ))}
          <div className="flex items-center flex-wrap justify-between gap-3 border-t border-base-200 pt-4">
            <span>
              ردیابی رتبه زنده{" "}
              <span className="text-xs text-base-content/60">(آزمایشی)</span>
            </span>
            <LiveRankSwitch row={account} />
          </div>
        </fieldset>
      </details>
    </div>
  );
}

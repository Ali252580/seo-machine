import { accessDays, type AccessDays } from "@/shared/accessWindow";
import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  setAccountAccess,
  setStaffRole,
} from "@/serverFunctions/accountAccess";
import { featureLabels, isFeature, type Scope } from "@/shared/accountAccess";
import type { Account } from "./UserDetails";
import { setLiveAccess } from "@/serverFunctions/liveRank";
import { staffRoles, reasonSchema } from "@/shared/adminActions";
type Edit =
  | { role: "user" | "finance" | "support" }
  | { scope: Scope | "live-rank"; enabled: boolean };
const labels = {
  ...featureLabels,
  account: "حساب",
  "live-rank": "ردیابی رتبه زنده",
};
export function AccountControls({ account }: { account: Account }) {
  const [confirm, setConfirm] = useState<Edit | null>(null);
  const [days, setDays] = useState<AccessDays>();
  const [reason, setReason] = useState("");
  const client = useQueryClient();
  const update = useMutation({
    mutationFn: async (edit: Edit) => {
      const data = { accountId: account.id, reason, days };
      if ("role" in edit)
        await setStaffRole({
          data: {
            ...data,
            role: edit.role,
            expected: account.staffRole ?? "user",
          },
        });
      else if (edit.scope === "live-rank")
        await setLiveAccess({ data: { ...data, enabled: edit.enabled } });
      else
        await setAccountAccess({
          data: { ...data, scope: edit.scope, enabled: edit.enabled },
        });
    },
    onSuccess: async () => {
      setDays(undefined);
      setConfirm(null);
      setReason("");
      await Promise.all(
        [
          "platform-admin-billing",
          "platform-admin-access",
          "live-rank-access",
        ].map((key) => client.invalidateQueries({ queryKey: [key] })),
      );
    },
  });
  const role = account.staffRole ?? "user";
  if (account.liveRankAdmin)
    return <p className="badge badge-primary badge-soft">مدیر پلتفرم</p>;
  const blocked = account.blocked ?? [];
  const disabled = blocked.includes("account");
  const features = [
    ...Object.keys(featureLabels).filter(isFeature),
    "live-rank" as const,
  ];
  const isOn = (key: (typeof features)[number]) =>
    key === "live-rank" ? !!account.liveRankEnabled : !blocked.includes(key);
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
            onClick={() => setConfirm({ scope: "account", enabled: disabled })}
          >
            {disabled ? "فعال‌سازی حساب" : "غیرفعال‌کردن حساب"}
          </button>
        )}
      </div>
      <label className="flex items-center justify-between">
        نقش پلتفرم
        <select
          className="select select-sm w-auto"
          disabled={!!confirm || update.isPending}
          value={role}
          onChange={(e) => {
            const next = e.target.value;
            if (next === "finance" || next === "support" || next === "user")
              setConfirm({ role: next });
          }}
        >
          {(["user", "support", "finance"] as const).map((r) => (
            <option
              key={r}
              value={r}
              disabled={!account.emailVerified && r !== "user"}
            >
              {staffRoles[r]}
            </option>
          ))}
        </select>
      </label>
      {confirm && (
        <form
          className="rounded-xl bg-base-200 p-4 grid gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            if (!update.isPending && reasonSchema.safeParse(reason).success)
              update.mutate(confirm);
          }}
        >
          <div className="break-all">
            {account.name} · <bdi>{account.email}</bdi>
            <p>
              شناسهٔ کاربر <bdi className="select-all">{account.id}</bdi>
            </p>
          </div>
          <strong>
            {"role" in confirm
              ? staffRoles[role] + " ← " + staffRoles[confirm.role]
              : labels[confirm.scope] +
                (confirm.enabled
                  ? " از غیرفعال به فعال"
                  : " از فعال به غیرفعال")}
          </strong>
          {"scope" in confirm &&
            confirm.scope === "account" &&
            !confirm.enabled && (
              <p>
                دسترسی به همهٔ فضاهای کاری قطع می‌شود. داده‌ها و موجودی حفظ
                می‌شوند.
              </p>
            )}
          {"scope" in confirm && confirm.scope !== "account" && (
            <Duration
              until={account.accessWindows?.[confirm.scope]}
              enabled={confirm.enabled}
              days={days}
              setDays={setDays}
              pending={update.isPending}
            />
          )}
          <input
            className="input w-full"
            aria-label="دلیل تغییر"
            placeholder="دلیل تغییر (حداقل ۳ حرف، بدون اطلاعات محرمانه)"
            required
            maxLength={240}
            disabled={update.isPending}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            ref={(node) => {
              if (node && !reason) node.focus();
            }}
          />
          <div className="flex gap-2">
            <button
              type="submit"
              className="btn btn-primary btn-sm"
              disabled={
                update.isPending || !reasonSchema.safeParse(reason).success
              }
            >
              تأیید و ثبت
            </button>
            <button
              type="button"
              className="btn btn-sm"
              disabled={update.isPending}
              onClick={() => {
                setDays(undefined);
                setConfirm(null);
                setReason("");
                update.reset();
              }}
            >
              انصراف
            </button>
          </div>
        </form>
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
            {features.filter(isOn).length.toLocaleString("fa-IR")} از{" "}
            {features.length.toLocaleString("fa-IR")}
          </span>
        </summary>
        <p className="my-2 text-xs leading-6 text-base-content/65">
          برای ثبت تغییر، دلیل را وارد و تأیید کنید. محدودیت‌های نقش و اشتراک
          همچنان برقرارند.
        </p>
        <fieldset
          disabled={update.isPending || !!confirm}
          className="divide-y divide-base-200"
        >
          {features.map((key) => {
            const enabled = isOn(key),
              live = key === "live-rank",
              until = account.accessWindows?.[key];
            return (
              <label
                key={key}
                className="flex items-center justify-between cursor-pointer gap-3 py-2.5 text-sm"
              >
                <span>
                  {labels[key]}
                  {live && " (آزمایشی)"}
                  <span
                    className={
                      "block text-xs mt-1 " +
                      (until ? "text-info" : "text-base-content/65")
                    }
                  >
                    {until
                      ? (enabled ? "فعال تا " : "غیرفعال تا ") +
                        localTime(until)
                      : enabled !== live
                        ? "پیش‌فرض"
                        : "تنظیم مدیر"}
                  </span>
                </span>
                <input
                  type="checkbox"
                  className="toggle toggle-sm toggle-primary"
                  role="switch"
                  aria-label={labels[key] + " برای " + account.email}
                  checked={enabled}
                  onChange={(event) => {
                    setDays(live && !enabled && !until ? 7 : undefined);
                    setConfirm({ scope: key, enabled: event.target.checked });
                  }}
                />
              </label>
            );
          })}
        </fieldset>
      </details>
    </div>
  );
}

function localTime(stamp: string) {
  return new Date(stamp).toLocaleString("fa-IR", {
    dateStyle: "medium",
    timeStyle: "short",
  });
}
function Duration({
  days,
  setDays,
  until,
  enabled,
  pending,
}: {
  days?: AccessDays;
  setDays: (value?: AccessDays) => void;
  until?: string;
  enabled: boolean;
  pending: boolean;
}) {
  return (
    <div className="space-y-2 text-sm">
      <p>فقط همین حساب · بدون تغییر نقش یا اعتبار</p>
      {until ? (
        <p>
          با تأیید، تغییر موقت پیش از پایان آن در {localTime(until)} لغو می‌شود.
        </p>
      ) : (
        <>
          <label className="flex items-center justify-between gap-2">
            مدت تغییر
            <select
              aria-label="مدت تغییر"
              className="select select-sm w-auto"
              disabled={pending}
              value={days ?? 0}
              onChange={(event) =>
                setDays(accessDays.safeParse(Number(event.target.value)).data)
              }
            >
              <option value="0">بدون انقضا</option>
              {accessDays.options.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.value.toLocaleString("fa-IR")} روز
                </option>
              ))}
            </select>
          </label>
          <p className="text-xs leading-6">
            {days
              ? "پس از " +
                days.toLocaleString("fa-IR") +
                " روز، دسترسی خودکار " +
                (enabled ? "غیرفعال" : "فعال") +
                " می‌شود."
              : "این تغییر تا اقدام بعدی مدیر برقرار می‌ماند."}
          </p>
        </>
      )}
    </div>
  );
}

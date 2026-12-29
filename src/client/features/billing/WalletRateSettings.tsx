import { reasonSchema } from "@/shared/adminActions";
import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { updateAdminWalletRate } from "@/serverFunctions/admin-billing";
import {
  normalizeAmount,
  rateLabels,
  walletLabel,
  type RateSource,
} from "@/shared/wallet";
import { formatPersianDate } from "@/shared/format";

export function WalletRateSettings({
  quote,
  enabled,
  onSaved,
}: {
  quote: { rials: number | null; source: RateSource; asOf: string | null };
  enabled: boolean;
  onSaved: () => void;
}) {
  const [reason, setReason] = useState("");
  const [input, setInput] = useState("");
  const parsed = normalizeAmount(input);
  const valid =
    Number.isSafeInteger(parsed) && parsed >= 1 && parsed <= 1_000_000_000;
  const save = useMutation({
    mutationFn: (rials: number | null) =>
      updateAdminWalletRate({ data: { rials, reason } }),
    onSuccess: () => {
      setReason("");
      setInput("");
      onSaved();
    },
  });
  return (
    <section
      id="admin-rate"
      className="space-y-2 rounded-xl border border-base-300 p-4 text-sm"
    >
      <h2 className="font-semibold">نرخ ریالی کیف پول</h2>
      <p>
        {rateLabels[quote.source]}{" "}
        {quote.rials && "· هر دلار " + walletLabel(1, quote.rials)}{" "}
        {quote.asOf &&
          "· " +
            formatPersianDate(quote.asOf, {
              dateStyle: "short",
              timeStyle: "short",
            })}
      </p>
      <p className="text-xs leading-6">
        این نرخ برای نمایش موجودی و شارژ دستی همهٔ فضاهاست. تعداد اعتبار و
        تراکنش‌های قبلی تغییر نمی‌کنند. نرخ درگاه جداست.
      </p>
      {enabled && (
        <details>
          <summary className="cursor-pointer link link-primary">
            تنظیم نرخ تبدیل
          </summary>
          <form
            className="mt-3 flex flex-wrap items-end gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              if (
                !!reasonSchema.safeParse(reason).success &&
                valid &&
                !save.isPending
              )
                save.mutate(parsed);
            }}
          >
            <input
              aria-label="دلیل تغییر"
              className="input input-sm w-full"
              placeholder="دلیل تغییر (حداقل ۳ حرف، بدون اطلاعات محرمانه)"
              required
              maxLength={240}
              value={reason}
              disabled={save.isPending}
              onChange={(e) => setReason(e.target.value)}
            />
            <label className="grid gap-1">
              ریال به ازای هر دلار
              <input
                className="input input-sm w-full"
                dir="ltr"
                inputMode="numeric"
                value={input}
                disabled={save.isPending}
                onChange={(e) => {
                  setInput(e.target.value);
                  save.reset();
                }}
              />
            </label>
            <button
              className="btn btn-primary btn-sm"
              disabled={
                !valid ||
                !reasonSchema.safeParse(reason).success ||
                save.isPending
              }
            >
              ذخیرهٔ نرخ دستی
            </button>
            {quote.source === "manual" && (
              <button
                className="btn btn-outline btn-sm"
                type="button"
                disabled={
                  save.isPending || !reasonSchema.safeParse(reason).success
                }
                onClick={() => save.mutate(null)}
              >
                بازگشت به نرخ سرور یا بازار
              </button>
            )}
          </form>
          {input && (
            <p className="mt-2 text-xs">
              {valid
                ? "معادل " + (parsed / 10).toLocaleString("fa-IR") + " تومان"
                : "مبلغ را به ریال و با عدد صحیح وارد کنید."}
            </p>
          )}
          {save.isError && <p role="alert">نرخ ذخیره نشد. دوباره تلاش کنید.</p>}
          {save.isSuccess && <p role="status">تنظیمات ذخیره شد.</p>}
        </details>
      )}
    </section>
  );
}

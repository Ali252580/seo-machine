import { reasonSchema } from "@/shared/adminActions";
import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { addAdminWalletCredit } from "@/serverFunctions/admin-billing";
import { normalizeAmount, creditAmount, walletLabel } from "@/shared/wallet";
import { AUTUMN_SEO_DATA_CREDITS_PER_USD as creditsPerDollar } from "@/shared/billing";
import { getStandardErrorMessage } from "@/client/lib/error-messages";
import { usd } from "./format";
export function WalletCreditForm({
  expectedBalance,
  organizationId,
  organizationName,
  rate,
  onSaved,
}: {
  expectedBalance: number;
  organizationId: string;
  organizationName: string;
  rate?: number | null;
  onSaved: () => void;
}) {
  const [reason, setReason] = useState("");
  const [id, setId] = useState("");
  const [amount, setAmount] = useState("");
  const [currency, setCurrency] = useState<"USD" | "IRR">(rate ? "IRR" : "USD");
  const parsed = normalizeAmount(amount);
  const credits = creditAmount(parsed, currency, rate);
  const save = useMutation({
    mutationFn: (operationId: string) =>
      addAdminWalletCredit({
        data: {
          id: operationId,
          reason,
          expectedBalance,
          organizationId,
          amount: parsed,
          expectedRate: currency === "IRR" ? (rate ?? undefined) : undefined,
          currency,
        },
      }),
    onSuccess: () => {
      setReason("");
      setAmount("");
      setId("");
      onSaved();
    },
  });
  return (
    <details className="mt-1 min-w-44">
      <summary className="link cursor-pointer">افزایش موجودی</summary>
      <form
        className="mt-2 grid gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          if (
            save.isPending ||
            !credits ||
            !reasonSchema.safeParse(reason).success ||
            !window.confirm(
              "افزایش موجودی " +
                organizationName +
                " از " +
                expectedBalance +
                " به " +
                (expectedBalance + credits) +
                " اعتبار؟",
            )
          )
            return;
          const operationId = id || crypto.randomUUID();
          setId(operationId);
          save.mutate(operationId);
        }}
      >
        <span className="text-xs">کیف پول {organizationName}</span>
        <select
          className="select select-sm"
          aria-label="واحد مبلغ"
          value={currency}
          disabled={save.isPending}
          onChange={(event) => {
            setCurrency(event.target.value === "IRR" ? "IRR" : "USD");
            setId("");
            save.reset();
          }}
        >
          <option value="USD">دلار</option>
          <option value="IRR" disabled={!rate}>
            ریال
          </option>
        </select>
        <p className="text-xs">
          {rate
            ? `هر دلار ${rate.toLocaleString("fa-IR")} ریال`
            : "نرخ ریال در دسترس نیست. از بخش «تنظیم نرخ ریال» نرخ دستی وارد کنید."}
        </p>
        <input
          className="input input-sm w-full"
          aria-label="مبلغ افزایش"
          type="text"
          inputMode={currency === "IRR" ? "numeric" : "decimal"}
          dir="ltr"
          required
          value={amount}
          disabled={save.isPending}
          onChange={(event) => {
            setAmount(event.target.value);
            setId("");
            save.reset();
          }}
        />
        {amount && (
          <div className="text-xs leading-6">
            {credits ? (
              <>
                {credits.toLocaleString("fa-IR")} اعتبار ·{" "}
                <bdi>{usd(credits / creditsPerDollar)}</bdi>
                {rate
                  ? " · " + walletLabel(credits / creditsPerDollar, rate)
                  : ""}
              </>
            ) : (
              "مبلغ معتبر و معادل حداقل یک اعتبار وارد کنید."
            )}
          </div>
        )}
        <input
          aria-label="دلیل تغییر"
          className="input input-sm w-full"
          placeholder="دلیل تغییر (حداقل ۳ حرف، بدون اطلاعات محرمانه)"
          required
          maxLength={240}
          value={reason}
          disabled={save.isPending}
          onChange={(e) => {
            setReason(e.target.value);
            setId("");
            save.reset();
          }}
        />
        {credits ? (
          <p>
            موجودی پس از شارژ{" "}
            {(expectedBalance + credits).toLocaleString("fa-IR")} اعتبار
          </p>
        ) : null}
        <button
          className="btn btn-primary btn-sm"
          type="submit"
          disabled={
            save.isPending ||
            !credits ||
            !reasonSchema.safeParse(reason).success
          }
        >
          ثبت افزایش اعتبار
        </button>
        {save.isSuccess && <p role="status">اعتبار اضافه شد.</p>}
        {save.isError && (
          <p role="alert">{getStandardErrorMessage(save.error)}</p>
        )}
      </form>
    </details>
  );
}

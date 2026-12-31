import { creditKinds } from "@/shared/creditRequest";
import { reasonSchema } from "@/shared/adminActions";
import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { addAdminWalletCredit } from "@/serverFunctions/admin-billing";
import { normalizeAmount, creditAmount, walletLabel } from "@/shared/wallet";
import { AUTUMN_SEO_DATA_CREDITS_PER_USD as creditsPerDollar } from "@/shared/billing";
import { getStandardErrorMessage } from "@/client/lib/error-messages";
import { usd } from "./format";
export function WalletCreditForm({
  walletExists = true,
  owner,
  projects,
  expectedBalance,
  organizationId,
  organizationName,
  rate,
  onSaved,
}: {
  walletExists?: boolean;
  owner?: string | null;
  projects?: number;
  expectedBalance: number;
  organizationId: string;
  organizationName: string;
  rate?: number | null;
  onSaved: () => void;
}) {
  const [kind, setKind] = useState<keyof typeof creditKinds>("manual_grant"),
    [reference, setReference] = useState("");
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
          kind,
          reference: kind === "manual_cash_received" ? reference : "",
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
      setReference("");
      setAmount("");
      setId("");
      onSaved();
    },
  });
  const identity = [
    organizationName,
    organizationId,
    owner?.replace(/^(.).+@/, "$1•••@"),
    projects == null ? null : projects.toLocaleString("fa") + " پروژه",
  ]
    .filter(Boolean)
    .join(" · ");
  if (!walletExists)
    return (
      <span className="text-warning-content">
        کیف پول ثبت نشده · نیازمند بررسی
      </span>
    );
  return (
    <details className="mt-1 min-w-0">
      <summary className="cursor-pointer text-primary font-medium">
        افزایش موجودی · <bdi>{organizationId.slice(-8)}</bdi>
      </summary>
      <form
        className="mt-2 grid gap-2 p-2 rounded-lg bg-base-200/60 text-start"
        onSubmit={(event) => {
          event.preventDefault();
          if (
            save.isPending ||
            !credits ||
            !reasonSchema.safeParse(reason).success ||
            !window.confirm(
              creditKinds[kind] +
                " " +
                reference +
                " · افزایش موجودی " +
                identity +
                "\n" +
                reason +
                " · " +
                parsed +
                " " +
                currency +
                (currency === "IRR" ? " · نرخ " + rate : "") +
                "\n" +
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
        <span className="text-xs">
          کیف پول <bdi className="wrap-anywhere">{identity}</bdi>
        </span>
        <label className="grid gap-1">
          نوع شارژ
          <select
            className="select select-sm w-full"
            value={kind}
            onChange={(e) => {
              const value = e.target.value;
              setKind(
                value === "adjustment" || value === "manual_cash_received"
                  ? value
                  : "manual_grant",
              );
              setId("");
              save.reset();
            }}
          >
            {Object.entries(creditKinds).map(([key, label]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </select>
        </label>
        {kind === "manual_cash_received" && (
          <input
            className="input input-sm w-full"
            aria-label="شماره رسید"
            placeholder="شماره رسید پرداخت"
            required
            minLength={4}
            maxLength={96}
            pattern="[a-zA-Z0-9._\-]+"
            value={reference}
            onChange={(e) => {
              setReference(e.target.value);
              setId("");
              save.reset();
            }}
          />
        )}
        <label className="grid gap-1">
          واحد مبلغ
          <select
            className="select select-sm w-full"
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
        </label>
        <p className="text-xs">
          {rate
            ? `هر دلار ${rate.toLocaleString("fa-IR")} ریال`
            : "نرخ ریال در دسترس نیست. از بخش «تنظیم نرخ ریال» نرخ دستی وارد کنید."}
        </p>
        <label className="grid gap-1">
          مبلغ افزایش
          <input
            className="input input-sm w-full"
            aria-label="مبلغ افزایش"
            placeholder="مبلغ افزایش"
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
        </label>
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
        <label className="grid gap-1">
          دلیل تغییر
          <input
            aria-label="دلیل تغییر"
            className="input input-sm w-full"
            placeholder="حداقل ۳ حرف"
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
          <span className="text-xs text-base-content/75">
            اطلاعات محرمانه وارد نکنید.
          </span>
        </label>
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
        {save.isSuccess && (
          <p role="status">
            {save.data?.queued
              ? "درخواست برای تأیید مدیر دیگر ثبت شد."
              : "اعتبار اضافه شد."}
          </p>
        )}
        {save.isError && (
          <p role="alert">{getStandardErrorMessage(save.error)}</p>
        )}
      </form>
    </details>
  );
}

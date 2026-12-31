import {
  WorkspaceTitle,
  headerAction,
} from "@/client/components/WorkspaceTitle";
import { walletLabel, rateLabels } from "@/shared/wallet";
import { createFileRoute, notFound, Link } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";
import { useBillingAccount } from "@/client/features/billing/useBillingAccount";
import { isHostedClientAuthMode } from "@/lib/auth-mode";
import { CREDIT_PACKAGES_USD } from "@/shared/billing";
import {
  confirmUsdtTopup,
  createNextPayCheckout,
  createZarinpalCheckout,
} from "@/serverFunctions/billing";

const PACKAGES = CREDIT_PACKAGES_USD;
type PackageAmount = (typeof PACKAGES)[number];

export const Route = createFileRoute("/_app/billing")({
  beforeLoad: () => {
    if (!isHostedClientAuthMode()) throw notFound();
  },
  component: BillingPage,
});

function BillingPage() {
  const account = useBillingAccount();
  const [amount, setAmount] = useState<PackageAmount>(10);
  const [txId, setTxId] = useState("");
  const [busy, setBusy] = useState(false);

  if (account.isError && !account.data)
    return (
      <div dir="rtl" className="p-6 space-y-3">
        <p role="alert">دریافت موجودی انجام نشد.</p>
        <button
          className="btn btn-outline btn-sm"
          onClick={() => void account.refetch()}
        >
          دریافت دوباره
        </button>
      </div>
    );
  if (!account.data) {
    return <div className="p-8">در حال دریافت موجودی اکانت…</div>;
  }

  const {
    canManage,
    unlimited,
    balanceUsd,
    credits,
    walletQuote: quote,
    nextPayRate,
  } = account.data;
  const priceRate = account.data.zarinpalEnabled
    ? quote.rials
    : account.data.nextPayEnabled
      ? nextPayRate
      : quote.rials;
  const zarinpalEnabled = account.data.zarinpalEnabled;
  const rialEnabled = zarinpalEnabled || account.data.nextPayEnabled;

  const usdtEnabled = account.data.usdtEnabled && !!account.data.usdtWallet;
  async function payInRials() {
    setBusy(true);
    try {
      const createCheckout = zarinpalEnabled
        ? createZarinpalCheckout
        : createNextPayCheckout;
      const result = await createCheckout({
        data: { amountUsd: amount },
      });
      window.location.assign(result.url);
    } catch {
      toast.error("ساخت پرداخت ریالی انجام نشد.");
      setBusy(false);
    }
  }

  async function confirmUsdt() {
    setBusy(true);
    try {
      await confirmUsdtTopup({
        data: { amountUsd: amount, transactionId: txId.trim() },
      });
      await account.refetch();
      setTxId("");
      toast.success("پرداخت تتر تأیید و اعتبار اضافه شد.");
    } catch {
      toast.error("تراکنش تأیید نشد یا قبلاً استفاده شده است.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main
      className="mx-auto h-full min-w-0 w-full max-w-3xl space-y-4 overflow-auto p-3 pb-24 md:p-6"
      dir="rtl"
    >
      <WorkspaceTitle kind="billing" title="شارژ اکانت">
        <button
          type="button"
          className={headerAction}
          disabled={account.isFetching}
          onClick={() => void account.refetch()}
        >
          {account.isFetching ? "در حال دریافت…" : "به‌روزرسانی"}
        </button>
      </WorkspaceTitle>
      {account.isError && (
        <p role="alert">
          به‌روزرسانی انجام نشد. آخرین موجودی دریافتی را می‌بینید.
        </p>
      )}
      <section className="space-y-2 rounded-2xl border border-primary/25 bg-primary/5 p-4 sm:p-6">
        <p className="text-sm">
          {unlimited ? "دسترسی مدیر سامانه" : "موجودی اکانت"}
        </p>
        <div className="text-2xl text-primary font-bold tabular-nums wrap-anywhere sm:text-3xl">
          {unlimited ? "نامحدود" : walletLabel(balanceUsd, quote.rials)}
        </div>
        {unlimited ? (
          <>
            <p className="text-sm">
              از شارژ اکانت شما کسر نمی‌شود. سرویس‌های متصل سهمیهٔ جدا دارند.
            </p>
            <Link className="btn btn-primary btn-sm" to="/admin/billing">
              موجودی کاربران و سرویس‌ها
            </Link>
          </>
        ) : (
          <>
            {quote.rials ? (
              <p className="text-xs leading-6">
                {credits.toLocaleString("fa-IR")} اعتبار ·{" "}
                {rateLabels[quote.source]} · هر ۱٬۰۰۰ اعتبار معادل{" "}
                {walletLabel(1, quote.rials)}
              </p>
            ) : (
              <p className="text-xs">
                نرخ ریال در دسترس نیست. موجودی به اعتبار نمایش داده می‌شود.
              </p>
            )}
            <p className="text-sm text-base-content/70">
              شارژ اکانت بین اعضای این فضای کاری مشترک است. هزینهٔ نگارش و
              ابزارهای سئو از همین موجودی کم می‌شود.
            </p>
          </>
        )}
      </section>
      {unlimited ? null : !canManage ? (
        <p className="text-sm">
          برای افزایش اعتبار، با مالک فضای کاری تماس بگیرید.
        </p>
      ) : !rialEnabled && !usdtEnabled ? (
        <p
          role="status"
          className="rounded-xl border border-base-300 p-4 text-sm leading-7"
        >
          شارژ آنلاین فعلاً فعال نیست. برای افزایش اعتبار با مدیر سامانه تماس
          بگیرید.
        </p>
      ) : (
        <>
          <section className="space-y-4 rounded-xl border border-base-300 bg-base-100 p-5">
            <h2 className="font-semibold">انتخاب بسته</h2>
            <p role="status" className="text-sm font-medium">
              مبلغ بستهٔ انتخابی · {walletLabel(amount, priceRate)}
            </p>
            <div className="grid gap-2 sm:grid-cols-3">
              {PACKAGES.map((value) => (
                <button
                  key={value}
                  type="button"
                  aria-pressed={amount === value}
                  disabled={busy}
                  className={`btn h-auto min-w-0 flex-wrap min-h-12 py-3 ${amount === value ? "btn-primary" : "btn-outline"}`}
                  onClick={() => setAmount(value)}
                >
                  {value === amount && <span aria-hidden>✓</span>}
                  {walletLabel(value, priceRate)}
                  {priceRate && (
                    <span className="text-xs font-normal">
                      {walletLabel(value, null)}
                    </span>
                  )}
                </button>
              ))}
            </div>
            {zarinpalEnabled && (
              <p className="text-xs">
                مبلغ‌ها تقریبی‌اند. مبلغ نهایی با نرخ تتر هنگام سفارش تعیین
                می‌شود.
              </p>
            )}
          </section>

          <div
            className={
              rialEnabled && usdtEnabled ? "grid gap-5 md:grid-cols-2" : ""
            }
          >
            {rialEnabled && (
              <section className="space-y-3 rounded-xl border border-base-300 bg-base-100 p-5">
                <h2 className="font-semibold">پرداخت ریالی</h2>
                <p className="text-sm text-base-content/60">
                  {zarinpalEnabled
                    ? "پرداخت با زرین‌پال با نرخ تتر هنگام سفارش."
                    : "پرداخت با کارت بانکی."}
                </p>
                <button
                  type="button"
                  className="btn btn-primary w-full"
                  disabled={busy}
                  onClick={() => void payInRials()}
                >
                  پرداخت ریالی
                </button>
              </section>
            )}
            {usdtEnabled && (
              <section className="space-y-3 rounded-xl border border-base-300 bg-base-100 p-5">
                <h2 className="font-semibold">پرداخت با تتر</h2>
                <p className="text-sm text-base-content/60">
                  {`برای بستهٔ انتخابی ${amount.toLocaleString("fa-IR")} تتر روی شبکهٔ TRC20 بفرستید و شناسهٔ تراکنش را ثبت کنید.`}
                </p>

                <code
                  className="block break-all rounded bg-base-200 p-2 text-xs"
                  dir="ltr"
                >
                  {account.data.usdtWallet}
                </code>
                <input
                  className="input input-bordered w-full"
                  dir="ltr"
                  placeholder="شناسهٔ تراکنش"
                  aria-label="شناسهٔ تراکنش"
                  disabled={busy}
                  value={txId}
                  onChange={(event) => setTxId(event.target.value)}
                />
                <button
                  type="button"
                  className="btn btn-primary w-full"
                  disabled={busy || !/^[a-f0-9]{64}$/i.test(txId.trim())}
                  onClick={() => void confirmUsdt()}
                >
                  بررسی و شارژ
                </button>
              </section>
            )}
          </div>
        </>
      )}
    </main>
  );
}

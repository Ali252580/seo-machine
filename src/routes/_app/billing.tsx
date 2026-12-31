import {
  WorkspaceTitle,
  headerAction,
} from "@/client/components/WorkspaceTitle";
import { WalletHistory } from "@/client/features/billing/WalletHistory";
import { walletLabel, rateLabels } from "@/shared/wallet";
import { createFileRoute, notFound, Link } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";
import { useBillingAccount } from "@/client/features/billing/useBillingAccount";
import { isHostedClientAuthMode } from "@/lib/auth-mode";
import { CREDIT_PACKAGES_USD } from "@/shared/billing";
import {
  requestCheckoutQuote,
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
  const [offer, setOffer] =
    useState<Awaited<ReturnType<typeof requestCheckoutQuote>>>();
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

  const organizationId = account.data.organizationId;
  const provider = zarinpalEnabled ? "zarinpal" : "nextpay";
  const confirmed =
    offer?.organizationId === organizationId &&
    offer.provider === provider &&
    offer.amountCredits === amount * 1000
      ? offer
      : undefined;
  async function payInRials() {
    setBusy(true);
    try {
      if (!confirmed) {
        setOffer(
          await requestCheckoutQuote({
            data: { organizationId, provider, amountUsd: amount },
          }),
        );
        setBusy(false);
        return;
      }
      const createCheckout = zarinpalEnabled
        ? createZarinpalCheckout
        : createNextPayCheckout;
      const result = await createCheckout({
        data: { amountUsd: amount, quoteId: confirmed.id },
      });
      window.location.assign(result.url);
    } catch {
      setOffer(undefined);
      toast.error("پرداخت انجام نشد. مبلغ را دوباره بررسی کنید.");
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
          {account.data.name} ·{" "}
          {unlimited ? "دسترسی مدیر سامانه" : "اعتبار قابل استفاده"}
        </p>
        <div className="text-2xl text-primary font-bold tabular-nums wrap-anywhere sm:text-3xl">
          {unlimited
            ? "نامحدود"
            : account.data.spendable.toLocaleString("fa-IR") + " اعتبار"}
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
                موجودی کل {credits.toLocaleString("fa-IR")} اعتبار · رزرو{" "}
                {account.data.reserved.toLocaleString("fa-IR")} · ارزش تقریبی{" "}
                {walletLabel(balanceUsd, quote.rials)} · غیرقابل برداشت ·{" "}
                {rateLabels[quote.source]} · هر ۱٬۰۰۰ اعتبار معادل{" "}
                {walletLabel(1, quote.rials)}
              </p>
            ) : (
              <p className="text-xs">
                موجودی کل {credits.toLocaleString("fa")} اعتبار · رزرو{" "}
                {account.data.reserved.toLocaleString("fa")} اعتبار
              </p>
            )}
            {account.data.spendable < credits - account.data.reserved && (
              <p>سقف مصرف ماهانه، اعتبار قابل استفاده را محدود کرده است.</p>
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
      ) : !rialEnabled ? (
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

          <div>
            {rialEnabled && (
              <section className="space-y-3 rounded-xl border border-base-300 bg-base-100 p-5">
                <h2 className="font-semibold">پرداخت ریالی</h2>
                <p className="text-sm text-base-content/60">
                  {confirmed
                    ? `${confirmed.amountIrt.toLocaleString("fa-IR")} تومان · ${rateLabels[confirmed.rateSource]} · معتبر تا ${new Date(confirmed.quoteExpiresAt).toLocaleTimeString("fa-IR")}`
                    : "پیش از پرداخت، مبلغ نهایی را بررسی کنید."}
                </p>
                <button
                  type="button"
                  className="btn btn-primary w-full"
                  disabled={busy}
                  onClick={() => void payInRials()}
                >
                  {confirmed ? "تأیید و پرداخت" : "بررسی مبلغ نهایی"}
                </button>
              </section>
            )}
          </div>
        </>
      )}
      {account.data.limits &&
        (account.data.limits.active.length > 0 ||
          account.data.limits.limits.length > 0) && (
          <details className="rounded-xl border border-base-300 p-3 text-sm leading-7">
            <summary className="cursor-pointer font-semibold">
              سقف ماهانه و رزروها
            </summary>
            <p>
              دورهٔ مصرف از ابتدای ماه میلادی به وقت جهانی است. زمان انقضا به
              وقت تهران نمایش داده می‌شود.
            </p>
            {account.data.limits.limits.map((l, i) => (
              <div className="border-t border-base-200 py-2" key={i}>
                <strong>
                  {l.scope === "org"
                    ? "اکانت"
                    : l.scope === "user"
                      ? "سهم شما"
                      : l.project}
                </strong>{" "}
                · مانده{" "}
                {Math.max(0, l.amount - l.spent - l.held).toLocaleString("fa")}{" "}
                از {l.amount.toLocaleString("fa")} اعتبار · مصرف{" "}
                {l.spent.toLocaleString("fa")} · رزرو{" "}
                {l.held.toLocaleString("fa")}
              </div>
            ))}
            {account.data.limits.active.map((h) => (
              <div key={h.id}>
                {h.project ?? "اکانت"} · {h.amount.toLocaleString("fa")} اعتبار
                تا{" "}
                {new Date(h.expires).toLocaleString("fa-IR", {
                  timeZone: "Asia/Tehran",
                })}{" "}
                · <bdi className="select-all wrap-anywhere">{h.id}</bdi>
              </div>
            ))}
          </details>
        )}
      {account.data.asOf && (
        <WalletHistory
          key={organizationId}
          organizationId={organizationId}
          stamp={account.data.asOf}
          manager={canManage}
        />
      )}
    </main>
  );
}

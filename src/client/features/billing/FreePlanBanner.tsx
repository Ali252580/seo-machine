import { walletLabel } from "@/shared/wallet";
import { LOW_CREDITS_THRESHOLD_USD } from "@/shared/billing";
import { Link } from "@tanstack/react-router";
import { useBillingAccount } from "@/client/features/billing/useBillingAccount";

export function FreePlanBanner() {
  const account = useBillingAccount();
  if (!account.data || account.data.unlimited) return null;
  if (
    account.data.balanceUsd > LOW_CREDITS_THRESHOLD_USD &&
    account.data.isPaying
  )
    return null;
  const { balanceUsd, walletRialsPerDollar } = account.data;
  const remaining = walletLabel(balanceUsd, walletRialsPerDollar);

  return (
    <div className="shrink-0 px-4 py-1.5 md:px-6">
      <div className="mx-auto max-w-7xl">
        <div
          className={`alert py-2 text-sm ${account.data.balanceUsd <= 0 ? "alert-error" : "alert-warning"}`}
        >
          <span>
            {account.data.balanceUsd <= 0
              ? "اعتبار شما تمام شده است."
              : `اعتبار باقی‌ماندهٔ فضای کاری ${remaining}`}{" "}
            <Link to="/billing" className="link link-primary font-medium">
              مشاهدهٔ کیف پول
            </Link>
          </span>
        </div>
      </div>
    </div>
  );
}

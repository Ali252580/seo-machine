import { ChevronLeft, Wallet, CircleAlert } from "lucide-react";
import { walletLabel } from "@/shared/wallet";
import { LOW_CREDITS_THRESHOLD_USD } from "@/shared/billing";
import { Link } from "@tanstack/react-router";
import { useBillingAccount } from "@/client/features/billing/useBillingAccount";

export function FreePlanBanner() {
  const { data } = useBillingAccount();
  if (
    !data ||
    data.unlimited ||
    (data.balanceUsd > LOW_CREDITS_THRESHOLD_USD && data.hasCreditAccess)
  )
    return null;
  const empty = data.balanceUsd <= 0;
  const low = data.balanceUsd <= LOW_CREDITS_THRESHOLD_USD;
  const remaining = walletLabel(data.balanceUsd, data.walletRialsPerDollar);
  const Icon = empty ? CircleAlert : Wallet;
  const message = empty
    ? "اعتبار تمام شده"
    : low
      ? "اعتبار رو به پایان است"
      : "شارژ اکانت";
  const tone = empty
    ? "bg-error/10 border-error/30"
    : low
      ? "bg-warning/10 border-warning/40"
      : "bg-base-200/60 border-base-300";
  return (
    <div className="max-w-[52%] shrink-0 md:max-w-none md:border-b md:border-base-300/70 md:px-6">
      <Link
        to="/billing"
        title={message + " · مشاهدهٔ شارژ اکانت"}
        aria-label={
          message + (empty ? "" : "، " + remaining) + "، مشاهدهٔ شارژ اکانت"
        }
        className={
          "mx-auto flex min-h-10 max-w-7xl items-center gap-1.5 rounded-xl border px-2 py-1 text-xs font-medium text-base-content motion-safe:transition-colors hover:text-primary md:gap-2 md:rounded-none md:border-0 md:bg-transparent md:px-0 " +
          tone
        }
      >
        <Icon
          size={16}
          aria-hidden
          className={
            empty
              ? "text-error"
              : low
                ? "text-amber-600 dark:text-amber-400"
                : "text-primary"
          }
        />
        <span className="flex flex-col items-center gap-0.5 md:flex-row md:gap-2">
          <span
            className={
              empty
                ? "font-semibold"
                : low
                  ? "text-[10px] md:text-xs"
                  : "hidden md:inline"
            }
          >
            {low && !empty && <span className="md:hidden">اعتبار کم</span>}
            <span className={low && !empty ? "hidden md:inline" : ""}>
              {message}
            </span>
          </span>
          {!empty && (
            <bdi className="font-bold tabular-nums wrap-anywhere">
              {remaining}
            </bdi>
          )}
        </span>
        <span className="ms-auto hidden md:inline font-semibold text-primary">
          مشاهدهٔ شارژ اکانت
        </span>
        <ChevronLeft size={14} aria-hidden className="shrink-0 text-primary" />
      </Link>
    </div>
  );
}

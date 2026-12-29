import type { WalletReview } from "@/server/billing/wallet-review";
import type { DirectoryResult } from "@/server/billing/admin-directory";
import type { StaffView } from "@/server/billing/staff-view";
import type { AdminBillingOverview } from "@/server/billing/admin-overview";
import {
  getPlatformAdminAccess as legacyAdminAccess,
  getAdminBillingOverview as legacyAdminOverview,
} from "@/serverFunctions/admin-billing";

const ADMIN_BILLING_PATH = "/api/admin/billing";

export async function getPlatformAdminAccess(signal: AbortSignal) {
  const response = await fetch(ADMIN_BILLING_PATH, { signal });
  if (response.status === 404) return legacyAdminAccess({ signal });
  if (response.status === 401 || response.status === 403) return false;
  if (!response.ok) throw new Error("UPSTREAM_UNAVAILABLE");

  const data: unknown = await response.json();
  return (
    typeof data === "object" &&
    data !== null &&
    "allowed" in data &&
    data.allowed === true
  );
}

export async function getAdminBillingOverview(
  range: { from: string; to: string },
  signal: AbortSignal,
  directory = "",
): Promise<AdminBillingOverview | StaffView | DirectoryResult | WalletReview> {
  const response = await fetch(
    `${ADMIN_BILLING_PATH}?${new URLSearchParams(range)}${directory}`,
    { signal },
  );
  if (!directory && response.status === 404)
    return legacyAdminOverview({ data: range, signal });
  if (response.status === 401) throw new Error("UNAUTHENTICATED");
  if (response.status === 403) throw new Error("FORBIDDEN");
  if (response.status === 400) throw new Error("VALIDATION_ERROR");
  if (!response.ok) throw new Error("UPSTREAM_UNAVAILABLE");
  const data:
    | DirectoryResult
    | AdminBillingOverview
    | StaffView
    | WalletReview = await response.json();
  return data;
}

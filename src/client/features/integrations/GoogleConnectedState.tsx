import { ConnectionDetails } from "./ConnectionDetails";
export function GoogleConnectedState({
  property,
  detail,
  email,
  onChange,
  onDisconnect,
  disconnecting,
  canManage,
  canManageAccounts,
  disabled,
}: {
  property: string;
  detail?: string | null;
  email?: string | null;
  onChange: () => void;
  onDisconnect: () => void;
  disconnecting: boolean;
  canManage: boolean;
  canManageAccounts: boolean;
  disabled: boolean;
}) {
  return (
    <div className="space-y-4">
      <ConnectionDetails site={property} propertyId={detail} account={email} />
      {canManage || canManageAccounts ? (
        <fieldset
          disabled={disconnecting || disabled}
          className="flex flex-wrap items-center gap-1"
        >
          <button
            type="button"
            className="btn btn-outline btn-sm border-base-300"
            onClick={onChange}
          >
            {canManage ? "تغییر سایت یا حساب" : "مدیریت حساب‌های گوگل"}
          </button>
          {canManage ? (
            <button
              type="button"
              className="btn btn-ghost btn-sm text-error hover:bg-error/10"
              onClick={onDisconnect}
            >
              {disconnecting ? "در حال قطع اتصال…" : "قطع اتصال پروژه"}
            </button>
          ) : null}
        </fieldset>
      ) : null}
    </div>
  );
}

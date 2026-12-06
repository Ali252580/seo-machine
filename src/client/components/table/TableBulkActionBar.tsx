import { ChevronDown, Download, Loader2, X } from "lucide-react";
import type { ReactNode } from "react";
import { PortalMenu } from "../PortalMenu";

export function TableBulkActionBar({
  selectedCount,
  selectedLabel = "انتخاب شده",
  actions,
  onClear,
  placement = "fixed",
}: {
  selectedCount: number;
  selectedLabel?: string;
  actions: ReactNode;
  onClear: () => void;
  placement?: "fixed" | "inline";
}) {
  if (selectedCount === 0) return null;

  const wrapperClass =
    placement === "fixed"
      ? "pointer-events-none fixed inset-x-0 bottom-6 z-30 flex justify-center px-4"
      : "flex justify-center";
  const toolbarClass =
    placement === "fixed"
      ? "pointer-events-auto flex max-w-full flex-wrap justify-center items-stretch overflow-visible rounded-xl border border-base-content/15 bg-base-300/85 shadow-2xl backdrop-blur"
      : "flex max-w-full flex-wrap justify-center items-stretch overflow-visible rounded-xl border border-base-content/15 bg-base-200";

  return (
    <div className={wrapperClass}>
      <div role="toolbar" aria-label="عملیات گروهی" className={toolbarClass}>
        <div className="flex items-center gap-2 border-e border-base-content/10 px-3 py-2 text-sm">
          <button
            type="button"
            aria-label="پاک کردن انتخاب‌ها"
            className="-ms-1 rounded p-1 text-base-content/55 hover:bg-base-content/10 hover:text-base-content"
            onClick={onClear}
          >
            <X className="size-3.5" />
          </button>
          <span className="font-medium tabular-nums">
            {selectedCount.toLocaleString("fa-IR")}
          </span>
          <span className="text-base-content/60">{selectedLabel}</span>
        </div>
        {actions}
      </div>
    </div>
  );
}

export function TableBulkActionButton({
  icon,
  children,
  onClick,
  disabled,
  variant = "default",
}: {
  icon?: ReactNode;
  children: ReactNode;
  onClick: () => void;
  disabled?: boolean;
  variant?: "default" | "danger";
}) {
  const color =
    variant === "danger"
      ? "text-error hover:bg-error/10"
      : "text-base-content/85 hover:bg-base-content/10";

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-sm disabled:opacity-50 ${color}`}
    >
      {icon}
      {children}
    </button>
  );
}

export function TableBulkExportMenu({
  actions,
  busy,
}: {
  actions: Array<{
    label: ReactNode;
    icon?: ReactNode;
    onClick: () => void;
    disabled?: boolean;
  }>;
  busy?: boolean;
}) {
  return (
    <TableExportMenu
      actions={actions}
      busy={busy}
      menuClassName="w-52"
      buttonClassName="inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-sm text-base-content/85 hover:bg-base-content/10 disabled:opacity-50"
    />
  );
}

export function TableExportMenu({
  actions,
  busy = false,
  compact = false,
  buttonClassName = "btn btn-sm gap-1",
  menuClassName = "w-56",
}: {
  actions: Array<{
    label: ReactNode;
    icon?: ReactNode;
    onClick: () => void;
    disabled?: boolean;
  }>;
  busy?: boolean;
  compact?: boolean;
  buttonClassName?: string;
  menuClassName?: string;
}) {
  return (
    <PortalMenu
      ariaLabel="دریافت خروجی"
      disabled={busy || actions.every((action) => action.disabled)}
      triggerClassName={buttonClassName}
      triggerContent={
        <>
          {busy ? (
            <Loader2 className="size-4 animate-spin" />
          ) : (
            <Download className="size-4" />
          )}
          <span className={compact ? "hidden lg:inline" : undefined}>
            دریافت خروجی
          </span>
          <ChevronDown className="size-3 opacity-60" />
        </>
      }
      menuClassName={menuClassName}
    >
      {(close) =>
        actions.map((action, index) => (
          <li key={index}>
            <button
              type="button"
              onClick={() => {
                close();
                action.onClick();
              }}
              disabled={action.disabled}
            >
              {action.icon}
              {action.label}
            </button>
          </li>
        ))
      }
    </PortalMenu>
  );
}

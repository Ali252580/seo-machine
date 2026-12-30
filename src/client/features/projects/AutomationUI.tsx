import type { ReactNode } from "react";

export const panel =
  "min-w-0 space-y-4 rounded-2xl border border-base-300 bg-base-100 p-3 sm:p-5 text-sm leading-7";
export const disclosure =
  "rounded-xl bg-base-200/60 px-3 open:pb-3 text-sm leading-7 [&>summary]:min-h-11 [&>summary]:content-center [&>summary]:font-medium [&>summary]:text-primary [&>summary]:marker:text-primary [&>summary]:cursor-pointer";

export function ReportHeading({
  title,
  id,
  detail,
  children,
}: {
  title: string;
  id?: string;
  detail?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <header className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
      <div className="min-w-0">
        <h2 id={id} className="text-base font-bold leading-7 sm:text-lg">
          {title}
        </h2>
        {detail != null && (
          <div className="mt-1 text-sm leading-6 text-base-content/75">
            {detail}
          </div>
        )}
      </div>
      {children}
    </header>
  );
}

export function ReportFilters({
  name,
  options,
  value,
  onChange,
}: {
  name: string;
  options: [string, string, number][];
  value: string;
  onChange: (key: string) => void;
}) {
  return (
    <div
      role="group"
      aria-label={name}
      className={
        "grid gap-1.5 sm:flex sm:flex-wrap " +
        (options.length === 3 ? "grid-cols-3" : "grid-cols-2")
      }
    >
      {options.map(([id, label, total]) => (
        <button
          key={id}
          type="button"
          aria-pressed={id === value}
          onClick={() => onChange(id)}
          className={
            "flex min-h-11 min-w-0 flex-wrap items-center justify-center gap-x-1.5 rounded-lg border p-1 text-xs leading-5 font-medium sm:px-4 sm:text-sm cursor-pointer transition-colors focus-visible:outline-2 focus-visible:outline-primary " +
            (id === value
              ? "bg-primary/10 text-primary border-primary/45 font-bold"
              : "text-base-content/75 border-base-300 hover:bg-base-200")
          }
        >
          {label}
          <span className="font-bold tabular-nums">
            {total.toLocaleString("fa")}
          </span>
        </button>
      ))}
    </div>
  );
}

export function SummaryNumbers({ items }: { items: [string, ReactNode][] }) {
  return (
    <dl
      className={
        "grid gap-x-2 gap-y-3 rounded-xl bg-base-200/60 py-3 px-2 text-center tabular-nums " +
        (items.length === 3 ? "grid-cols-3" : "grid-cols-2 sm:grid-cols-4")
      }
    >
      {items.map(([label, value]) => (
        <div key={label} className="min-w-0">
          <dt className="text-xs leading-6 text-base-content/75">{label}</dt>
          <dd className="text-base font-bold">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

export function ReportEmpty({ children }: { children: ReactNode }) {
  return (
    <div
      role="status"
      className="rounded-xl border border-dashed border-base-300 bg-base-200/30 px-4 py-7 text-center text-sm leading-7 text-base-content/80"
    >
      {children}
    </div>
  );
}

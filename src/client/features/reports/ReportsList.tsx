import { reportKind } from "./reportLabels";
import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { FileText, Trash2 } from "lucide-react";
import { ListFilter } from "@/client/components/ListFilter";
import { PortalMenu } from "@/client/components/PortalMenu";
import { matchesFilter } from "@/client/lib/text-filter";
import { formatCreatedBy } from "@/client/features/reports/shared";
import { formatRelativeTime } from "@/client/lib/relative-time";
import { formatPersianDate } from "@/shared/format";
import type { ReportListItem } from "@/serverFunctions/reports";
import { REPORT_APP_LIST_LIMIT } from "@/types/schemas/reports";

export function ReportsList({
  projectId,
  reports,
  onDelete,
}: {
  projectId: string;
  reports: ReportListItem[];
  onDelete: (report: ReportListItem) => void;
}) {
  const [query, setQuery] = useState("");
  const [kind, setKind] = useState("");
  if (!reports.length)
    return (
      <section className="space-y-3 rounded-box border border-dashed border-base-300 p-6 text-center">
        <FileText className="mx-auto size-8 text-primary" aria-hidden="true" />
        <h2 className="text-lg font-semibold">هنوز گزارشی ذخیره نشده است</h2>
      </section>
    );
  const kinds: string[] = Array.from(
    new Set(reports.map((r) => reportKind(r.skill))),
  );
  const filter = kinds.includes(kind) ? kind : "";
  const visible = reports.filter(
    (report) =>
      (!filter || reportKind(report.skill) === filter) &&
      matchesFilter(
        query,
        report.title,
        formatCreatedBy(report),
        report.templateName ?? "",
        reportKind(report.skill),
        report.skill ?? "",
      ),
  );
  return (
    <section
      aria-label="فهرست گزارش‌ها"
      className="rounded-box border border-base-300 bg-base-100"
    >
      <div className="grid items-center gap-3 border-b border-base-300 bg-base-200/40 p-4 sm:grid-cols-[1fr_minmax(16rem,22rem)]">
        <div>
          <h2 className="font-semibold">گزارش‌های ذخیره‌شده</h2>
          <p role="status" className="mt-1 text-xs text-base-content/70">
            {visible.length.toLocaleString("fa-IR")} از{" "}
            {reports.length.toLocaleString("fa-IR")} گزارش
          </p>
        </div>
        <ListFilter
          label="جست‌وجو در عنوان، سازنده یا نوع"
          value={query}
          onChange={setQuery}
        />
      </div>
      {kinds.length > 1 && (
        <div
          role="group"
          aria-label="نوع گزارش"
          className="flex flex-wrap gap-1 border-b border-base-300 py-2 px-3"
        >
          {["", ...kinds].map((label) => (
            <button
              type="button"
              className={
                "btn min-h-11 btn-sm " +
                (filter === label ? "btn-primary" : "btn-ghost")
              }
              key={label}
              aria-label={
                label === "عملکرد جست‌وجوی گوگل" ? "سرچ کنسول" : label || "همه"
              }
              aria-pressed={filter === label}
              onClick={() => setKind(label)}
            >
              {label === "گزارش نهایی سئو"
                ? "نهایی"
                : label === "عملکرد جست‌وجوی گوگل"
                  ? "سرچ کنسول"
                  : label
                    ? "سایر"
                    : "همه"}
            </button>
          ))}
        </div>
      )}
      {visible.length ? (
        <ul className="divide-y divide-base-300">
          {visible.map((report) => (
            <li
              key={report.id}
              className="flex items-start gap-2 px-4 py-3 hover:bg-base-200/50 focus-within:bg-base-200/50 sm:items-center sm:gap-3"
            >
              <span
                aria-hidden="true"
                className="hidden size-10 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary sm:grid"
              >
                <FileText className="size-5" />
              </span>
              <div className="grid min-w-0 flex-1 items-center gap-2 md:grid-cols-[minmax(0,2fr)_minmax(0,1.3fr)_auto] md:gap-4">
                <Link
                  to="/p/$projectId/reports/$reportId"
                  params={{ projectId, reportId: report.id }}
                  className="link link-hover rounded min-h-11 inline-flex items-center font-semibold motion-safe:transition-colors hover:text-primary leading-6 wrap-anywhere focus-visible:outline-2 focus-visible:outline-primary"
                >
                  {report.title}
                </Link>
                <div className="min-w-0 space-y-1 text-xs leading-5 text-base-content/75">
                  {report.templateName || report.skill ? (
                    <p className="font-medium wrap-anywhere">
                      {report.templateName ??
                        (report.skill === "search-performance"
                          ? "عملکرد جست‌وجوی گوگل"
                          : report.skill === "seo-final"
                            ? "جامع"
                            : report.skill)}
                    </p>
                  ) : null}
                  <p className="wrap-anywhere">
                    سازنده‌  <bdi>{formatCreatedBy(report)}</bdi>
                  </p>
                </div>
                <time
                  className="text-xs text-base-content/70"
                  dateTime={report.updatedAt}
                  title={formatRelativeTime(report.updatedAt)}
                >
                  <span className="md:sr-only">آخرین تغییر · </span>
                  {formatPersianDate(report.updatedAt)}
                </time>
              </div>
              <PortalMenu
                ariaLabel={`عملیات گزارش ${report.title}`}
                triggerClassName="btn btn-ghost btn-square min-h-11 min-w-11"
              >
                {(close) => (
                  <li>
                    <button
                      className="text-error"
                      onClick={() => {
                        close();
                        onDelete(report);
                      }}
                    >
                      <Trash2 className="size-4" />
                      حذف گزارش
                    </button>
                  </li>
                )}
              </PortalMenu>
            </li>
          ))}
        </ul>
      ) : (
        <div className="px-4 py-8 text-center text-sm">
          گزارشی با این مشخصات پیدا نشد.{" "}
          <button
            className="btn min-h-11 btn-ghost text-primary"
            type="button"
            onClick={() => {
              setKind("");
              setQuery("");
            }}
          >
            پاک کردن فیلترها
          </button>
        </div>
      )}
      {reports.length === REPORT_APP_LIST_LIMIT && (
        <p className="border-t border-base-300 p-3 text-xs text-base-content/70">
          جست‌وجو در {REPORT_APP_LIST_LIMIT.toLocaleString("fa-IR")} گزارش اخیر
          انجام می‌شود.
        </p>
      )}
    </section>
  );
}

import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { ReportsList } from "@/client/features/reports/ReportsList";
import { SearchSnapshotCard } from "@/client/features/reports/SearchSnapshotCard";
import {
  DeleteReportModal,
  reportsQueryKey,
  useDeleteReport,
} from "@/client/features/reports/shared";
import { getStandardErrorMessage } from "@/client/lib/error-messages";
import { listReports, type ReportListItem } from "@/serverFunctions/reports";
import { REPORT_APP_LIST_LIMIT } from "@/types/schemas/reports";

export const Route = createFileRoute("/_project/p/$projectId/reports/")({
  component: ReportsPage,
});

function ReportsPage() {
  const { projectId } = Route.useParams();
  const [pendingDelete, setPendingDelete] = useState<ReportListItem | null>(
    null,
  );

  const reportsQuery = useQuery({
    queryKey: reportsQueryKey(projectId),
    queryFn: () =>
      listReports({ data: { projectId, limit: REPORT_APP_LIST_LIMIT } }),
    // This page exists to inspect what an agent just wrote; the app-wide
    // 5-minute staleTime would show a pre-save list as current.
    staleTime: 0,
  });

  const deleteMutation = useDeleteReport(projectId, () =>
    setPendingDelete(null),
  );

  return (
    <div className="overflow-auto px-4 py-4 pb-24 md:px-6 md:py-6 md:pb-8">
      <div className="mx-auto max-w-5xl space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-2xl font-semibold">گزارش‌ها</h1>
            <p className="text-sm text-base-content/70">
              گزارش عملکرد بسازید، گزارش‌های قبلی را بخوانید یا یک بررسی سفارشی
              درخواست کنید.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Link
              to="/p/$projectId/sam"
              params={{ projectId }}
              className="btn btn-ghost btn-sm"
            >
              گزارش سفارشی با دستیار
            </Link>
            <Link
              to="/p/$projectId/reports/templates"
              params={{ projectId }}
              className="btn btn-ghost btn-sm"
            >
              قالب‌های گزارش
            </Link>
          </div>
        </div>

        <SearchSnapshotCard key={projectId} projectId={projectId} />
        {reportsQuery.isPending ? (
          <div
            className="flex justify-center py-10"
            role="status"
            aria-label="در حال دریافت گزارش‌ها"
          >
            <span className="loading loading-spinner loading-md" />
          </div>
        ) : reportsQuery.isError ? (
          <div className="alert alert-error" role="alert">
            <span className="text-sm">
              {getStandardErrorMessage(
                reportsQuery.error,
                "دریافت گزارش‌ها انجام نشد",
              )}
            </span>
            <button
              type="button"
              className="btn btn-sm"
              disabled={reportsQuery.isFetching}
              onClick={() => void reportsQuery.refetch()}
            >
              تلاش دوباره
            </button>
          </div>
        ) : (
          <ReportsList
            projectId={projectId}
            reports={reportsQuery.data.reports}
            onDelete={setPendingDelete}
          />
        )}
      </div>

      {pendingDelete ? (
        <DeleteReportModal
          title={pendingDelete.title}
          isPending={deleteMutation.isPending}
          onClose={() => setPendingDelete(null)}
          onConfirm={() => deleteMutation.mutate(pendingDelete.id)}
        />
      ) : null}
    </div>
  );
}

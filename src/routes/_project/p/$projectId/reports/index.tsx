import { latestFinal } from "@/client/features/reports/reportLabels";
import { MessagesSquare, Files } from "lucide-react";
import {
  WorkspaceTitle,
  headerAction,
} from "@/client/components/WorkspaceTitle";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { ReportsList } from "@/client/features/reports/ReportsList";
import { FinalCard } from "@/client/features/reports/FinalCard";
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
    <div className="overflow-auto px-4 py-4 pb-24 md:px-6 md:pb-8">
      <div className="mx-auto max-w-5xl space-y-4">
        <WorkspaceTitle
          kind="reports"
          title="گزارش‌ها"
          detail={
            reportsQuery.isPending
              ? "در حال دریافت…"
              : reportsQuery.isError
                ? "دریافت ناموفق"
                : reportsQuery.data.reports.length.toLocaleString("fa") +
                  " گزارش"
          }
        >
          <div className="flex flex-wrap items-center gap-2 *:grow @[43rem]:shrink-0">
            <Link
              to="/p/$projectId/sam"
              params={{ projectId }}
              className={headerAction}
            >
              <MessagesSquare
                size={16}
                aria-hidden
                className="hidden @[20rem]:block"
              />
              <span>
                گزارش{" "}
                <span className="sr-only @[22rem]:not-sr-only">سفارشی </span>با
                دستیار
              </span>
            </Link>
            <Link
              to="/p/$projectId/reports/templates"
              params={{ projectId }}
              className={headerAction}
            >
              <Files size={16} aria-hidden className="hidden @[20rem]:block" />
              قالب‌های گزارش
            </Link>
          </div>
        </WorkspaceTitle>
        <FinalCard
          owner={!!reportsQuery.data?.owner}
          key={"final-" + projectId}
          projectId={projectId}
          latest={latestFinal(reportsQuery.data?.reports ?? [])}
        />
        <details
          key={projectId}
          className="rounded-box border border-base-300 bg-base-100"
        >
          <summary className="cursor-pointer px-4 py-3 min-h-12 font-semibold text-sm text-primary">
            ساخت گزارش جداگانهٔ سرچ کنسول
          </summary>
          <SearchSnapshotCard projectId={projectId} />
        </details>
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
            key={projectId}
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

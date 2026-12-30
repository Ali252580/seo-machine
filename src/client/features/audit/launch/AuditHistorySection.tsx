import { ExternalUrlCell } from "@/client/components/table/url";
import { Link } from "@tanstack/react-router";
import { ScanSearch, Trash2 } from "lucide-react";
import type { getAuditHistory } from "@/serverFunctions/audit";
import { PortalMenu } from "@/client/components/PortalMenu";
import { formatDate, StatusBadge } from "@/client/features/audit/shared";

export function AuditHistorySection({
  projectId,
  history,
  isLoading,
  onDelete,
}: {
  projectId: string;
  history: Awaited<ReturnType<typeof getAuditHistory>>;
  isLoading: boolean;
  onDelete: (auditId: string) => void;
}) {
  if (history.length === 0 && !isLoading) {
    return (
      <div className="flex items-center justify-center py-6">
        <div className="text-center text-base-content/75 space-y-3">
          <ScanSearch className="size-12 mx-auto opacity-30" />
          <p className="text-lg font-medium">هنوز ممیزی‌ای ثبت نشده است.</p>
        </div>
      </div>
    );
  }

  if (history.length === 0) return null;

  return (
    <div className="card bg-base-100 border border-base-300">
      <div className="card-body gap-3">
        <h2 className="card-title text-base">ممیزی‌های قبلی</h2>
        <div className="overflow-x-auto">
          <table className="table table-sm max-md:block max-md:[&_tbody]:block">
            <thead className="max-md:sr-only">
              <tr>
                <th>تاریخ</th>
                <th>نشانی</th>
                <th>وضعیت</th>
                <th>صفحه‌ها</th>
                <th>Lighthouse</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {history.map((audit) => (
                <tr
                  key={audit.id}
                  className="hover group max-md:grid max-md:grid-cols-[minmax(0,1fr)_auto] max-md:py-2 max-md:[&_td]:min-w-0"
                >
                  <td className="text-xs text-base-content/70">
                    {formatDate(audit.startedAt)}
                  </td>
                  <td className="max-md:row-start-1 max-md:col-span-2 md:max-w-[220px] truncate">
                    <ExternalUrlCell value={audit.startUrl} />
                  </td>
                  <td>
                    <StatusBadge status={audit.status} />
                  </td>
                  <td>
                    {(audit.pagesTotal || audit.pagesCrawled).toLocaleString(
                      "fa",
                    )}
                    <span className="md:hidden"> صفحه</span>
                  </td>
                  <td>
                    {audit.ranLighthouse ? (
                      <span className="badge badge-ghost badge-xs">
                        <span className="md:hidden">Lighthouse · </span>انجام شد
                      </span>
                    ) : null}
                  </td>
                  <td className="max-md:col-span-2 max-md:[&_button]:min-h-11">
                    <HistoryActions
                      projectId={projectId}
                      auditId={audit.id}
                      onDelete={onDelete}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

function HistoryActions({
  projectId,
  auditId,
  onDelete,
}: {
  projectId: string;
  auditId: string;
  onDelete: (auditId: string) => void;
}) {
  return (
    <div className="flex items-center justify-end gap-2 transition-opacity max-md:justify-between">
      <Link
        to="/p/$projectId/audit"
        params={{ projectId }}
        search={{ auditId, tab: "issues" }}
        className="btn btn-primary btn-sm max-md:min-h-11 max-md:flex-1"
      >
        مشاهده
      </Link>
      <PortalMenu ariaLabel="عملیات ممیزی">
        {(close) => (
          <li>
            <button
              className="text-error"
              onClick={() => {
                close();
                onDelete(auditId);
              }}
            >
              <Trash2 className="size-3.5" />
              Delete audit
            </button>
          </li>
        )}
      </PortalMenu>
    </div>
  );
}

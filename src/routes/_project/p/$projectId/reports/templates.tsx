import {
  WorkspaceTitle,
  headerAction,
} from "@/client/components/WorkspaceTitle";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { ChevronLeft, Plus } from "lucide-react";
import { toast } from "sonner";
import { ConfirmDeleteModal } from "@/client/components/ConfirmDeleteModal";
import { ReportTemplateForm } from "@/client/features/reports/ReportTemplateForm";
import { ReportPresetGallery } from "@/client/features/reports/ReportPresetGallery";
import type { TemplateDraft } from "@/client/features/reports/reportPresets";
import { ReportTemplatesList } from "@/client/features/reports/ReportTemplatesList";
import { reportsQueryKey } from "@/client/features/reports/shared";
import { getStandardErrorMessage } from "@/client/lib/error-messages";
import { captureClientEvent } from "@/client/lib/posthog";
import {
  deleteReportTemplate,
  listReportTemplates,
} from "@/serverFunctions/reportTemplates";
import type { ReportTemplate } from "@/types/schemas/report-templates";

export const Route = createFileRoute(
  "/_project/p/$projectId/reports/templates",
)({
  component: ReportTemplatesPage,
});

const templatesQueryKey = (projectId: string) =>
  ["report-templates", projectId] as const;

function ReportTemplatesPage() {
  const { projectId } = Route.useParams();
  return <ProjectTemplates key={projectId} projectId={projectId} />;
}

function ProjectTemplates({ projectId }: { projectId: string }) {
  const queryClient = useQueryClient();
  // `{}` opens the form for a new template; `{ template }` opens it for an edit.
  const [form, setForm] = useState<{
    template?: ReportTemplate;
    draft?: TemplateDraft;
  } | null>(null);
  const [pendingDelete, setPendingDelete] = useState<ReportTemplate | null>(
    null,
  );

  const templatesQuery = useQuery({
    queryKey: templatesQueryKey(projectId),
    queryFn: () => listReportTemplates({ data: { projectId } }),
  });

  const invalidate = () => {
    void queryClient.invalidateQueries({
      queryKey: templatesQueryKey(projectId),
    });
    // The reports list renders the template name in its Type column.
    void queryClient.invalidateQueries({
      queryKey: reportsQueryKey(projectId),
    });
  };

  const deleteMutation = useMutation({
    mutationFn: (templateId: string) =>
      deleteReportTemplate({ data: { projectId, templateId } }),
    onSuccess: (_result, templateId) => {
      captureClientEvent("report_template:deleted", {
        project_id: projectId,
        template_id: templateId,
      });
      toast.success("قالب حذف شد.");
      setPendingDelete(null);
      invalidate();
    },
    onError: (error: Error) => {
      toast.error(getStandardErrorMessage(error, "حذف قالب انجام نشد."));
    },
  });

  return (
    <div className="overflow-auto px-4 py-4 pb-24 md:px-6 md:pb-8">
      <div className="mx-auto max-w-5xl space-y-4">
        <WorkspaceTitle
          kind="templates"
          title="قالب‌های گزارش"
          detail={
            templatesQuery.isError
              ? "دریافت ناموفق"
              : templatesQuery.isPending
                ? "در حال دریافت…"
                : templatesQuery.data.templates.length.toLocaleString("fa") +
                  " قالب ذخیره‌شده"
          }
        >
          <div className="flex flex-wrap items-center gap-2 *:grow @[43rem]:shrink-0">
            <Link
              to="/p/$projectId/reports"
              params={{ projectId }}
              className={headerAction}
            >
              <ChevronLeft className="size-4 rtl:rotate-180" />
              گزارش‌ها
            </Link>
            <button
              type="button"
              className={headerAction}
              onClick={() => setForm({})}
            >
              <Plus className="size-4" />
              قالب جدید
            </button>
          </div>
        </WorkspaceTitle>

        <ReportPresetGallery
          remaining={templatesQuery.data?.remaining}
          onChoose={(draft) => setForm({ draft })}
        />
        <h2 className="text-lg font-semibold">قالب‌های ذخیره‌شدهٔ پروژه</h2>
        {templatesQuery.isPending ? (
          <div className="flex justify-center py-10">
            <span className="loading loading-spinner loading-md" />
          </div>
        ) : templatesQuery.isError ? (
          <div className="alert alert-error">
            <span className="text-sm">
              {getStandardErrorMessage(
                templatesQuery.error,
                "بارگذاری قالب‌ها انجام نشد.",
              )}
            </span>
          </div>
        ) : (
          <ReportTemplatesList
            templates={templatesQuery.data.templates}
            onEdit={(template) => setForm({ template })}
            onDelete={setPendingDelete}
          />
        )}
      </div>

      {form ? (
        <ReportTemplateForm
          projectId={projectId}
          template={form.template}
          initialDraft={form.draft}
          onClose={() => setForm(null)}
          onSaved={() => {
            toast.success("قالب در پروژه ذخیره شد.");
            setForm(null);
            invalidate();
          }}
        />
      ) : null}

      {pendingDelete ? (
        <ConfirmDeleteModal
          title={`قالب «${pendingDelete.name}» حذف شود؟`}
          detail="گزارش‌هایی که پیش‌تر با این قالب نوشته شده‌اند در دسترس می‌مانند."
          confirmLabel="حذف قالب"
          isPending={deleteMutation.isPending}
          onClose={() => setPendingDelete(null)}
          onConfirm={() => deleteMutation.mutate(pendingDelete.id)}
        />
      ) : null}
    </div>
  );
}

import { useProjectFields } from "./projectFields";
import { brainSetupNotice } from "@/shared/brainSetup";
import * as React from "react";
import { ProjectAutomationSettings } from "./ProjectAutomationSettings";
import { Link, useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ProjectMarketFields } from "@/client/features/projects/ProjectMarketFields";
import {
  getErrorCode,
  getStandardErrorMessage,
} from "@/client/lib/error-messages";
import {
  clearLastProjectId,
  getLastProjectId,
} from "@/client/lib/active-project";
import {
  archiveProject,
  getProjects,
  updateProject,
} from "@/serverFunctions/projects";
import { projectLabel } from "./projectLabels";
import type { ProjectSummary } from "./types";

export function ProjectGeneralSettings({ projectId }: { projectId: string }) {
  const projectsQuery = useQuery({
    queryKey: ["projects"],
    queryFn: () => getProjects(),
  });
  const projects = projectsQuery.data ?? [];
  const project = projects.find((entry) => entry.id === projectId) ?? null;

  if (!project && !projectsQuery.isPending) {
    return (
      <div role="alert" className="flex flex-wrap items-center gap-3 p-4">
        <span>
          {projectsQuery.isError
            ? "دریافت تنظیمات پروژه ناموفق بود."
            : "این پروژه در فهرست فعال فضای کاری نیست."}
        </span>
        <button
          type="button"
          className="btn min-h-11"
          disabled={projectsQuery.isFetching}
          onClick={() => void projectsQuery.refetch()}
        >
          تلاش دوباره
        </button>
        <Link to="/projects" className="btn min-h-11">
          فهرست پروژه‌ها
        </Link>
      </div>
    );
  }
  if (!project) {
    return (
      <div className="flex justify-center py-10">
        <span
          role="status"
          aria-label="دریافت تنظیمات پروژه"
          className="loading loading-spinner loading-md"
        />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* key resets the form's local state when switching between projects */}
      <GeneralSection key={project.id} project={project} />
      <ProjectAutomationSettings
        key={`automation-${project.id}`}
        projectId={project.id}
      />
      <DangerSection
        key={"archive-" + project.id}
        project={project}
        canArchive={projects.length > 1}
      />
    </div>
  );
}

function GeneralSection({ project }: { project: ProjectSummary }) {
  const queryClient = useQueryClient();
  const [name, setName] = React.useState(project.name);
  const [domain, setDomain] = React.useState(project.domain ?? "");
  const fields = useProjectFields(name, domain);
  const [market, setMarket] = React.useState({
    locationCode: project.locationCode,
    languageCode: project.languageCode,
  });

  const updateMutation = useMutation({
    mutationFn: () =>
      updateProject({
        data: {
          projectId: project.id,
          name: name.trim(),
          domain: domain.trim() || undefined,
          ...market,
        },
      }),
    onSuccess: async (updated) => {
      await queryClient.invalidateQueries({ queryKey: ["projects"] });
      if (updated.domain !== project.domain) {
        await Promise.all(
          [
            "semanticBrain",
            "gscConnection",
            "gscSites",
            "searchPerformance",
            "searchPerformanceTable",
            "dashboardGscReport",
            "dashboardActivation",
          ].map((key) =>
            queryClient.invalidateQueries({ queryKey: [key, project.id] }),
          ),
        );
      }
      setDomain((current) =>
        current === domain ? (updated.domain ?? "") : current,
      );
      setName((current) => (current === name ? updated.name : current));
      toast.success("پروژه به‌روزرسانی شد");
    },
    onError: (error) =>
      toast.error(
        getErrorCode(error) === "CONFLICT"
          ? "پروژهٔ پیش‌فرض از قبل وجود دارد. نام دیگری انتخاب کنید یا دامنه وارد کنید."
          : getStandardErrorMessage(error, "به‌روزرسانی پروژه ناموفق بود"),
      ),
  });

  const isDirty =
    name.trim() !== project.name ||
    (domain.trim() || "") !== (project.domain ?? "") ||
    market.locationCode !== project.locationCode ||
    market.languageCode !== project.languageCode;

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (updateMutation.isPending) return;
    if (!fields.validate(event.currentTarget)) return;
    updateMutation.mutate();
  };

  return (
    <section className="space-y-3 rounded-xl border border-base-300 bg-base-100 p-4">
      <h2 className="text-base font-bold">عمومی</h2>
      <form onSubmit={handleSubmit} className="space-y-4">
        <label className="flex flex-col gap-1.5 text-sm">
          <span className="font-medium">نام</span>
          <input
            type="text"
            name="name"
            aria-invalid={fields.problem?.field === "name"}
            aria-describedby={
              fields.problem?.field === "name" ? fields.id : undefined
            }
            value={name}
            onChange={(event) => setName(event.target.value)}
            maxLength={120}
            className="input input-bordered w-full"
          />
        </label>
        {fields.problem?.field === "name" && (
          <p role="alert" id={fields.id} className="text-sm text-error">
            {fields.problem.message}
          </p>
        )}

        <label className="flex flex-col gap-1.5 text-sm">
          <span className="font-medium">
            دامنه <span className="text-base-content/50">(اختیاری)</span>
          </span>
          <input
            type="text"
            name="domain"
            aria-invalid={fields.problem?.field === "domain"}
            aria-describedby={
              fields.problem?.field === "domain" ? fields.id : undefined
            }
            value={domain}
            onChange={(event) => setDomain(event.target.value)}
            placeholder="example.com"
            inputMode="url"
            autoCapitalize="none"
            spellCheck={false}
            dir="ltr"
            maxLength={255}
            className="input input-bordered w-full"
          />
        </label>
        {fields.problem?.field === "domain" && (
          <p role="alert" id={fields.id} className="text-sm text-error">
            {fields.problem.message}
          </p>
        )}

        {!project.domain && domain.trim() && (
          <p className="text-xs text-base-content/70">{brainSetupNotice}</p>
        )}
        <div className="flex flex-col gap-1.5">
          <ProjectMarketFields value={market} onChange={setMarket} />
          <span className="text-xs text-base-content/50">
            پیش‌فرض تحقیق کلمات، نتایج جست‌وجو و تحلیل دامنه است.
          </span>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            className="btn btn-primary btn-sm min-h-11"
            disabled={updateMutation.isPending || !isDirty}
          >
            ذخیرهٔ تغییرات
          </button>
        </div>
      </form>
    </section>
  );
}

function DangerSection({
  project,
  canArchive,
}: {
  project: ProjectSummary;
  canArchive: boolean;
}) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [confirming, setConfirming] = React.useState(false);

  const archiveMutation = useMutation({
    mutationFn: () => archiveProject({ data: { projectId: project.id } }),
    onSuccess: async () => {
      if (getLastProjectId() === project.id) clearLastProjectId();
      await queryClient.invalidateQueries({ queryKey: ["projects"] });
      toast.success("پروژه بایگانی شد");
      // Re-resolve to a remaining project via the landing redirect.
      void navigate({ to: "/" });
    },
    onError: (error) =>
      toast.error(getStandardErrorMessage(error, "بایگانی پروژه ناموفق بود")),
  });

  return (
    <section className="space-y-3 rounded-xl border border-error/30 bg-base-100 p-4">
      <h2 className="text-base font-bold">بایگانی پروژه</h2>

      {confirming ? (
        <div className="space-y-3">
          <p className="text-sm text-base-content/70">
            با بایگانی پروژهٔ{" "}
            <span className="font-medium text-base-content">
              {projectLabel(project)}
            </span>{" "}
            ، پروژه از فهرست فعال خارج می‌شود و ردیابی رتبهٔ زمان‌بندی‌شدهٔ آن
            متوقف می‌شود. بعداً می‌توانید آن را از صفحهٔ پروژه‌ها بازیابی کنید.
          </p>
          <div className="flex gap-2">
            <button
              type="button"
              className="btn btn-error btn-sm min-h-11"
              onClick={() => archiveMutation.mutate()}
              disabled={archiveMutation.isPending}
            >
              بله، پروژه بایگانی شود
            </button>
            <button
              type="button"
              className="btn btn-ghost btn-sm min-h-11"
              onClick={() => setConfirming(false)}
              disabled={archiveMutation.isPending}
            >
              انصراف
            </button>
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-4">
          <p className="text-sm text-base-content/60">
            {canArchive
              ? "بایگانی، پروژه را از فهرست فعال خارج می‌کند. اطلاعات آن حفظ می‌شود."
              : "برای بایگانی، دست‌کم یک پروژهٔ دیگر باید فعال باشد."}
          </p>
          <button
            type="button"
            className="btn btn-outline btn-error btn-sm min-h-11 shrink-0"
            onClick={() => setConfirming(true)}
            disabled={!canArchive}
          >
            بایگانی پروژه
          </button>
        </div>
      )}
    </section>
  );
}

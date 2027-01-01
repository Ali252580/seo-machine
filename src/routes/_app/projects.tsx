import {
  matchesProject,
  projectLabel,
  projectQuery,
} from "@/client/features/projects/projectLabels";
import { connectionNotices } from "@/serverFunctions/recovery";
import { SharedProject } from "@/client/features/projects/SharedProject";
import {
  WorkspaceTitle,
  headerAction,
} from "@/client/components/WorkspaceTitle";
import * as React from "react";
import { Link, createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronRight, Plus } from "lucide-react";
import { toast } from "sonner";
import {
  getArchivedProjects,
  getProjects,
  restoreProject,
} from "@/serverFunctions/projects";
import {
  getErrorCode,
  getStandardErrorMessage,
} from "@/client/lib/error-messages";
import { getLastProjectId } from "@/client/lib/active-project";
import { CreateProjectModal } from "@/client/features/projects/CreateProjectModal";
import { organizationContextQueryOptions } from "@/client/features/team/organizationQueries";
import { useSession } from "@/lib/auth-client";
import { isHostedClientAuthMode } from "@/lib/auth-mode";

export const Route = createFileRoute("/_app/projects")({
  component: ProjectsPage,
});

function ProjectsPage() {
  const [creating, setCreating] = React.useState(false);
  const { data: session } = useSession();
  const email = session?.user?.email;
  const organizationQuery = useQuery({
    ...organizationContextQueryOptions(),
    enabled: isHostedClientAuthMode() && Boolean(email),
  });
  const notices = useQuery({
    queryKey: [
      "connection-notices",
      session?.user.id,
      organizationQuery.data?.organizationId,
    ],
    enabled:
      isHostedClientAuthMode() &&
      !!session?.user.id &&
      !!organizationQuery.data?.organizationId,
    queryFn: () => connectionNotices(),
    gcTime: 0,
    retry: false,
  });
  const organizationName = organizationQuery.data?.organizationName;
  // Read after mount to keep SSR/first render stable.
  const [currentProjectId, setCurrentProjectId] = React.useState<string | null>(
    null,
  );
  React.useEffect(() => {
    setCurrentProjectId(getLastProjectId());
  }, []);
  const projectsQuery = useQuery({
    queryKey: ["projects"],
    queryFn: () => getProjects(),
  });
  const projects = projectsQuery.data ?? [];
  const [filter, setFilter] = React.useState("");
  const needle = projects.length > 1 ? projectQuery(filter) : "";
  const visible = projects.filter((p) => !needle || matchesProject(p, needle));

  return (
    <div className="h-full overflow-auto px-4 py-4 pb-24 md:px-6 md:pb-8">
      <div className="mx-auto w-full max-w-2xl space-y-4">
        <WorkspaceTitle
          kind="projects"
          title="پروژه‌ها"
          detail={
            email && (
              <span>
                {organizationName && <>فضای کاری {organizationName} · </>}
                <bdi data-ph-mask>{email}</bdi>
              </span>
            )
          }
        >
          <button
            type="button"
            className={headerAction}
            onClick={() => setCreating(true)}
          >
            <Plus className="size-4" />
            پروژهٔ جدید
          </button>
        </WorkspaceTitle>
        {notices.data?.map((p) => (
          <div key={p.id} className="alert" dir="rtl">
            پشتیبانی درخواست کرده اتصال گوگل برای <bdi>{p.domain}</bdi> را بررسی
            کنید. اگر قبلاً انجام داده‌اید، اقدام دیگری لازم نیست.
            <Link
              className="link"
              to="/p/$projectId/settings/integrations"
              params={{ projectId: p.id }}
            >
              بررسی اتصال‌ها
            </Link>
          </div>
        ))}
        {isHostedClientAuthMode() && session?.user.id && (
          <SharedProject uid={session.user.id} />
        )}
        {projectsQuery.isLoading ? (
          <div className="flex justify-center py-10">
            <span className="loading loading-spinner loading-md" />
          </div>
        ) : projectsQuery.isError ? (
          <div role="alert" className="flex items-center justify-between gap-3">
            <p className="text-sm text-error">بارگیری پروژه‌ها ناموفق بود.</p>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => void projectsQuery.refetch()}
            >
              تلاش دوباره
            </button>
          </div>
        ) : (
          <section className="space-y-3">
            {projects.length > 1 && (
              <div className="flex items-center gap-2">
                <input
                  className="input min-w-0 flex-1 min-h-11"
                  type="search"
                  aria-label="جست‌وجوی پروژه"
                  placeholder="نام پروژه یا دامنه"
                  value={filter}
                  onChange={(event) => setFilter(event.target.value)}
                />
                <span role="status" className="text-sm">
                  {visible.length.toLocaleString("fa")} پروژه
                </span>
              </div>
            )}
            {!visible.length && (
              <p className="p-4 text-sm">
                {projects.length
                  ? "پروژه‌ای با این نام یا دامنه پیدا نشد."
                  : "برای شروع، پروژهٔ جدید بسازید."}
              </p>
            )}
            <ul className="divide-y divide-base-300 overflow-hidden rounded-xl border border-base-300 bg-base-100 empty:hidden">
              {visible.map((project) => (
                <li key={project.id} className="flex items-center gap-2 pe-2">
                  <Link
                    to="/p/$projectId"
                    params={{ projectId: project.id }}
                    className="flex min-w-0 flex-1 items-center justify-between gap-3 p-3 transition-colors hover:bg-base-200/40"
                  >
                    <span className="flex min-w-0 flex-col">
                      <span className="flex items-center gap-2">
                        <span className="truncate font-medium">
                          {projectLabel(project)}
                        </span>
                        {project.id === currentProjectId ? (
                          <span className="shrink-0 rounded-full bg-base-300/70 px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wide text-base-content/60">
                            فعال
                          </span>
                        ) : null}
                      </span>
                      <span
                        dir={project.domain ? "ltr" : "rtl"}
                        className="truncate text-xs text-base-content/75"
                      >
                        {project.domain ?? "دامنه‌ای ثبت نشده است"}
                      </span>
                    </span>
                    <ChevronRight className="size-4 shrink-0 text-primary rtl:rotate-180" />
                  </Link>
                  <Link
                    to="/p/$projectId/settings"
                    params={{ projectId: project.id }}
                    aria-label={"تنظیمات " + projectLabel(project)}
                    className="btn btn-ghost min-h-11 text-xs"
                  >
                    تنظیمات
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}

        <ArchivedProjects />
      </div>

      {creating ? (
        <CreateProjectModal onClose={() => setCreating(false)} />
      ) : null}
    </div>
  );
}

function ArchivedProjects() {
  const queryClient = useQueryClient();
  const archivedQuery = useQuery({
    queryKey: ["projects", "archived"],
    queryFn: () => getArchivedProjects(),
  });
  const archived = archivedQuery.data ?? [];

  const restoreMutation = useMutation({
    mutationFn: (projectId: string) =>
      restoreProject({ data: { archivedProjectId: projectId } }),
    onSuccess: async () => {
      // Prefix match invalidates both the active and archived lists.
      await queryClient.invalidateQueries({ queryKey: ["projects"] });
      toast.success("پروژه بازیابی شد");
    },
    onError: (error) =>
      toast.error(
        getErrorCode(error) === "CONFLICT"
          ? "ابتدا نام پروژهٔ پیش‌فرض فعال را تغییر دهید یا برای آن دامنه ثبت کنید."
          : getStandardErrorMessage(error, "بازیابی پروژه ناموفق بود"),
      ),
  });

  if (archivedQuery.isError && archived.length === 0) {
    return (
      <div role="alert" className="flex flex-wrap items-center gap-3">
        دریافت فهرست بایگانی ناموفق بود.
        <button
          type="button"
          className="btn min-h-11"
          disabled={archivedQuery.isFetching}
          onClick={() => void archivedQuery.refetch()}
        >
          تلاش دوباره
        </button>
      </div>
    );
  }
  if (archived.length === 0) return null;

  return (
    <section className="space-y-3">
      <h2 className="text-sm font-medium text-base-content/50">بایگانی‌شده</h2>
      <ul className="divide-y divide-base-300 overflow-hidden rounded-lg border border-base-300 bg-base-100">
        {archived.map((project) => (
          <li
            key={project.id}
            className="flex items-center justify-between gap-3 p-3"
          >
            <span className="flex min-w-0 flex-col">
              <span className="truncate font-medium text-base-content/70">
                {projectLabel(project)}
              </span>
              <span
                dir={project.domain ? "ltr" : "rtl"}
                className="truncate text-xs text-base-content/50"
              >
                {project.domain ?? "دامنه‌ای ثبت نشده است"}
              </span>
            </span>
            <button
              type="button"
              className="btn btn-ghost btn-sm min-h-11 shrink-0"
              aria-label={"بازیابی " + projectLabel(project)}
              onClick={() => restoreMutation.mutate(project.id)}
              disabled={restoreMutation.isPending}
            >
              بازیابی
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

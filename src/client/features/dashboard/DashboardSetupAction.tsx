import { brainSetupNotice } from "@/shared/brainSetup";
import { useState } from "react";
import { useForm } from "@tanstack/react-form";
import { Link, useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useAgentSetupPrompt } from "@/client/features/ai-mcp/useAgentSetupPrompt";
import { CopyButton } from "@/client/features/ai-mcp/SetupControls";
import { SearchConsoleConnectionCard } from "@/client/features/gsc/SearchConsoleConnectionCard";
import { CreateProjectModal } from "@/client/features/projects/CreateProjectModal";
import { ProjectMarketFields } from "@/client/features/projects/ProjectMarketFields";
import type { ProjectSummary } from "@/client/features/projects/types";
import { InviteTeammateModal } from "@/client/features/team/InviteTeammateModal";
import { organizationContextQueryOptions } from "@/client/features/team/organizationQueries";
import { getStandardErrorMessage } from "@/client/lib/error-messages";
import { captureClientEvent } from "@/client/lib/posthog";
import { hasOrgPermission } from "@/lib/org-permissions";
import { getProjects, setProjectWebsite } from "@/serverFunctions/projects";
import { markDashboardCompetitorClicked } from "@/serverFunctions/dashboard";
import type { DashboardSetupStep } from "@/types/schemas/dashboard";
import { IRAN_LOCATION_CODE } from "@/shared/keyword-locations";
import { parseResearchTarget } from "@/shared/researchScope";

const projectPrompt = `در SEO Machine برای هر سایت یک پروژه بساز. ابتدا پروژه‌های موجود را بررسی کن و پروژهٔ تکراری نساز. کشور و زبان هر سایت را تنظیم کن و اگر اطلاعاتی کم است از من بپرس.

فهرست سایت‌ها را اینجا جایگزین کنید.
- نام پروژه، نشانی سایت، کشور، زبان`;

export function DashboardSetupAction({
  step,
  projectId,
  onComplete,
}: {
  step: DashboardSetupStep;
  projectId: string;
  onComplete: () => void;
}) {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [showModal, setShowModal] = useState(false);
  const { prompt } = useAgentSetupPrompt();
  const org = useQuery(organizationContextQueryOptions());
  const projects = useQuery({
    queryKey: ["projects"],
    queryFn: () => getProjects(),
    enabled: step === "domain" || step === "competitor",
  });
  const project = projects.data?.find((item) => item.id === projectId);
  const iran = project?.locationCode === IRAN_LOCATION_CODE;
  const competitor = useMutation({
    mutationFn: () => markDashboardCompetitorClicked({ data: { projectId } }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: ["dashboardActivation", projectId],
      });
      onComplete();
      if (iran)
        void navigate({
          to: "/p/$projectId/recommendations",
          hash: "seo-skill-results",
          params: { projectId },
        });
      else void navigate({ to: "/p/$projectId/domain", params: { projectId } });
    },
    onError: (error) => toast.error(getStandardErrorMessage(error)),
  });
  if (step === "domain")
    return project ? (
      <WebsiteForm project={project} onComplete={onComplete} />
    ) : projects.isError ? (
      <p role="alert" className="text-sm text-error">
        {getStandardErrorMessage(projects.error)}
      </p>
    ) : (
      <div className="skeleton h-36" aria-busy />
    );
  if (step === "mcp")
    return (
      <div className="max-w-2xl space-y-4">
        <p className="text-sm leading-relaxed text-base-content/65">
          برای راه‌اندازی، این متن را به دستیار خود بدهید.
        </p>
        <div className="flex flex-col gap-4 rounded-lg border border-base-300 bg-base-200/25 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-sm font-medium">SEO Machine MCP</p>
            <p className="mt-1 text-xs text-base-content/60">
              اتصال عامل + مهارت‌های اختیاری سئو
            </p>
          </div>
          <div className="shrink-0 [&>button]:h-10 [&>button]:w-full [&>button]:gap-2 [&>button]:text-sm">
            <CopyButton
              primary
              value={prompt}
              label="کپی متن راه‌اندازی"
              successMessage="متن راه‌اندازی کپی شد"
              onCopy={() =>
                captureClientEvent("onboarding:setup_prompt_copy", {
                  source: "dashboard",
                })
              }
            />
          </div>
        </div>
        <a
          href={`/ai?projectId=${encodeURIComponent(projectId)}`}
          target="_blank"
          rel="noreferrer"
          className="inline-block text-xs text-base-content/60 underline decoration-base-content/25 underline-offset-4 hover:text-base-content"
        >
          راهنمای راه‌اندازی دستی
        </a>
      </div>
    );
  if (step === "competitor")
    return (
      <div className="space-y-4">
        <p className="text-sm leading-relaxed text-base-content/65">
          {iran
            ? "برای پیدا کردن و مقایسهٔ رقبا، بخش «رقبا» را در خودکارسازی سئو باز کنید."
            : "ترافیک تخمینی، کلمات و صفحات رقیب را بررسی کنید."}
        </p>
        <button
          type="button"
          className="btn btn-primary btn-sm"
          disabled={competitor.isPending || projects.isPending}
          onClick={() => competitor.mutate()}
        >
          {iran ? "بررسی رقبا" : "بررسی دامنه"}
        </button>
      </div>
    );

  const canManage =
    org.data &&
    hasOrgPermission(
      org.data.role,
      step === "project"
        ? { project: ["create"] }
        : step === "team"
          ? { invitation: ["create"] }
          : { integration: ["manage"] },
    );
  if (!canManage)
    return (
      <p className="text-sm text-base-content/65">
        {org.isPending
          ? "در حال بررسی دسترسی…"
          : org.isError
            ? getStandardErrorMessage(org.error)
            : "از مالک یا مدیر فضای کاری کمک بگیرید."}
      </p>
    );
  if (step === "gsc")
    return (
      <SearchConsoleConnectionCard
        projectId={projectId}
        returnTo={
          typeof window === "undefined"
            ? undefined
            : `${window.location.href.split("#")[0]}#connect-gsc`
        }
      />
    );
  if (step === "project")
    return (
      <div className="space-y-4">
        <p className="text-sm leading-relaxed text-base-content/65">
          برای هر سایت پروژهٔ جدا بسازید.
        </p>
        <button
          type="button"
          className="btn btn-primary btn-sm"
          onClick={() => setShowModal(true)}
        >
          ساخت پروژهٔ دیگر
        </button>
        <details className="rounded-lg border border-base-300 p-4">
          <summary className="cursor-pointer text-sm font-medium">
            راه‌اندازی چند سایت با دستیار
          </summary>
          <div className="mt-3 space-y-3">
            <p className="text-sm text-base-content/65">
              <Link to="/ai" search={{ projectId }} className="link">
                دستیار را وصل کنید
              </Link>
              و این متن را همراه فهرست سایت‌ها به آن بدهید.
            </p>
            <pre className="whitespace-pre-wrap break-words font-sans text-sm leading-relaxed text-base-content/65">
              {projectPrompt}
            </pre>
            <CopyButton
              value={projectPrompt}
              label="کپی متن ساخت پروژه"
              successMessage="متن ساخت پروژه کپی شد"
            />
          </div>
        </details>
        {showModal && (
          <CreateProjectModal onClose={() => setShowModal(false)} />
        )}
      </div>
    );
  return (
    <div className="space-y-4">
      <p className="text-sm leading-relaxed text-base-content/65">
        برای همکاری در پروژه‌ها هم‌تیمی خود را دعوت کنید.
      </p>
      <button
        type="button"
        className="btn btn-primary btn-sm"
        onClick={() => setShowModal(true)}
      >
        دعوت هم‌تیمی
      </button>
      {showModal && (
        <InviteTeammateModal
          onClose={() => setShowModal(false)}
          onInvited={() => {
            void queryClient.invalidateQueries({
              queryKey: ["organization-team"],
            });
            void queryClient.invalidateQueries({
              queryKey: ["dashboardActivation"],
            });
          }}
        />
      )}
    </div>
  );
}

function WebsiteForm({
  project,
  onComplete,
}: {
  project: ProjectSummary;
  onComplete: () => void;
}) {
  const queryClient = useQueryClient();
  const save = useMutation({
    mutationFn: (value: {
      domain: string;
      locationCode: number;
      languageCode: string;
    }) => setProjectWebsite({ data: { projectId: project.id, ...value } }),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["projects"] }),
        queryClient.invalidateQueries({
          queryKey: ["dashboardActivation", project.id],
        }),
        queryClient.invalidateQueries({
          queryKey: ["semanticBrain", project.id],
        }),
        queryClient.invalidateQueries({
          queryKey: ["dashboardOverview", project.id],
        }),
        queryClient.invalidateQueries({
          queryKey: ["projectAccess", project.id],
        }),
      ]);
      toast.success("سایت ذخیره شد");
      onComplete();
    },
    onError: (error) =>
      toast.error(
        getStandardErrorMessage(error, "سایت ذخیره نشد. دوباره تلاش کنید."),
      ),
  });
  const form = useForm({
    defaultValues: {
      domain: project.domain ?? "",
      market: {
        locationCode: project.locationCode,
        languageCode: project.languageCode,
      },
    },
    onSubmit: ({ value }) =>
      save.mutate({ domain: value.domain.trim(), ...value.market }),
  });
  return (
    <form
      className="max-w-lg space-y-4"
      onSubmit={(event) => {
        event.preventDefault();
        event.stopPropagation();
        void form.handleSubmit();
      }}
    >
      <p className="text-sm leading-relaxed text-base-content/65">
        نشانی سایت و کشور مخاطبان را وارد کنید.{" "}
        {!project.domain && brainSetupNotice}
      </p>
      <form.Field
        name="domain"
        validators={{
          onChange: ({ value }) => {
            const parsed = parseResearchTarget(value);
            return parsed.ok ? undefined : parsed.message;
          },
        }}
      >
        {(field) => (
          <label className="flex flex-col gap-1.5 text-sm">
            <span className="font-medium">نشانی سایت</span>
            <input
              type="text"
              required
              maxLength={255}
              placeholder="example.com"
              className="input input-bordered w-full"
              value={field.state.value}
              onBlur={field.handleBlur}
              onChange={(event) => field.handleChange(event.target.value)}
              aria-invalid={field.state.meta.errors.length > 0}
            />
            {field.state.meta.errors.length > 0 && (
              <span className="text-xs text-error">
                {field.state.meta.errors.join(", ")}
              </span>
            )}
          </label>
        )}
      </form.Field>
      <form.Field name="market">
        {(field) => (
          <ProjectMarketFields
            value={field.state.value}
            onChange={field.handleChange}
          />
        )}
      </form.Field>
      <form.Subscribe
        selector={(state) => [state.canSubmit, state.isSubmitting]}
      >
        {([canSubmit, isSubmitting]) => (
          <button
            type="submit"
            className="btn btn-primary btn-sm"
            disabled={!canSubmit || isSubmitting || save.isPending}
          >
            {save.isPending ? "در حال ذخیره…" : "ذخیرهٔ سایت"}
          </button>
        )}
      </form.Subscribe>
    </form>
  );
}

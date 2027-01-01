import { RevisionReview, revisionInput } from "../../content/RevisionReview";
import { ProjectBrainPanel } from "./ProjectBrainPanel";
import { profileCaps, INITIAL_BRAIN_BATCHES } from "@/shared/brainSetup";
import { getBrain } from "@/serverFunctions/projectBrain";
import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CustomSections, ResearchLog } from "./ContextDetails";
import { getStandardErrorMessage } from "@/client/lib/error-messages";

import {
  getProjectContext,
  analyzeProjectSite,
} from "@/serverFunctions/projectContext";
import { CompetitorsSection } from "./CompetitorsSection";
import { ProseSections } from "./ProseSections";
import { KeyPagesSection } from "./KeyPagesSection";
import { ImportantPagesFromGsc } from "./ImportantPagesFromGsc";
import { projectContextQueryKey } from "./shared";

export function ProjectContextPage({ projectId }: { projectId: string }) {
  const [review, setReview] =
    React.useState<ReturnType<typeof revisionInput>>();
  const [view, setView] = React.useState("overview");
  const queryClient = useQueryClient();
  const [cap, setCap] = React.useState<(typeof profileCaps)[number]>(300);
  const [memory, includeMemory] = React.useState(false);
  const brain = useQuery({
    queryKey: ["semanticBrain", projectId, ""],
    queryFn: () => getBrain({ data: { projectId, keyword: "" } }),
  });

  const [editingPageId, setEditingPageId] = React.useState<string | null>(null);
  const contextQuery = useQuery({
    queryKey: projectContextQueryKey(projectId),
    queryFn: () => getProjectContext({ data: { projectId } }),
    // This page exists to inspect what agents just wrote; the app-wide
    // 5-minute staleTime would show pre-SAM-turn memory as current.
    staleTime: 0,
  });
  const {
    mutate: initializeContext,
    data: analysis,
    isPending: initializationPending,
    isError: initializationError,
    error: initializationFailure,
  } = useMutation({
    mutationFn: () =>
      analyzeProjectSite({
        data: {
          projectId,
          domain: brain.data?.domain ?? "",
          version: contextQuery.data?.profile?.updated ?? "",
          memory,
          cap,
          requestId: crypto.randomUUID(),
        },
      }),
    onSuccess: ({ context }) => {
      queryClient.setQueryData(projectContextQueryKey(projectId), context);
      void queryClient.invalidateQueries({
        queryKey: ["semanticBrain", projectId],
      });
    },
  });

  React.useEffect(() => setEditingPageId(null), [projectId]);

  if (contextQuery.isPending) {
    return (
      <div className="flex justify-center py-10">
        <span className="loading loading-spinner loading-md" />
      </div>
    );
  }

  if (contextQuery.isError) {
    return (
      <div className="alert alert-error" role="alert">
        <span className="text-sm">
          {getStandardErrorMessage(
            contextQuery.error,
            "دریافت زمینهٔ پروژه انجام نشد",
          )}
        </span>
        <button
          type="button"
          className="btn btn-sm"
          disabled={contextQuery.isFetching}
          onClick={() => void contextQuery.refetch()}
        >
          تلاش دوباره
        </button>
      </div>
    );
  }

  const context = contextQuery.data;

  return (
    // key remounts the whole page when the project switches under it, so no
    // draft, open form, or edit state can carry over to another project.
    <div key={projectId} className="space-y-4">
      <nav
        className="grid grid-cols-2 sm:grid-cols-4 rounded-2xl border border-base-300 bg-base-100 gap-1 p-1.5 [&_button]:min-h-11"
        aria-label="اطلاعات پروژه"
      >
        {(
          [
            ["overview", "مشخصات سایت"],
            ["rivals", "رقبا", context.competitors.length],
            ["pages", "صفحات کلیدی", context.keyPages.length],
            ["more", "سابقه و جزئیات"],
          ] as const
        ).map(([id, label, count]) => (
          <button
            type="button"
            className={
              "rounded-xl py-3 px-1 text-sm " +
              (view === id
                ? "text-primary-content bg-primary font-bold"
                : "hover:bg-base-200")
            }
            key={id}
            onClick={() => setView(id)}
            aria-pressed={view === id}
          >
            {label}
            {count != null ? " (" + count.toLocaleString("fa") + ")" : ""}
          </button>
        ))}
      </nav>

      <div hidden={view !== "overview"}>
        <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_20rem]">
          <main className="min-w-0 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-base-300 bg-base-100 px-4 py-3">
              <span className="text-sm" role="status">
                {initializationPending ? (
                  <>
                    <span className="loading loading-spinner loading-sm" /> در
                    حال بررسی صفحات سایت…
                  </>
                ) : context.profile ? (
                  "آخرین تحلیل " +
                  new Date(context.profile.updated).toLocaleDateString("fa-IR")
                ) : (
                  "معرفی سایت"
                )}
              </span>
              {brain.data?.domain && brain.data.canEdit ? (
                <details className="w-full">
                  <summary className="text-primary cursor-pointer py-3 font-bold">
                    تحلیل اختیاری با OpenAI
                  </summary>
                  <p className="text-sm leading-7">
                    ویرایش دستی در همین صفحه هزینه‌ای ندارد. تحلیل، نمونهٔ متن
                    صفحات و مشخصات سایت را به OpenAI می‌فرستد. فقط مصرف واقعی از
                    شارژ اکانت کم می‌شود. اگر خروجی کامل نباشد هم ممکن است هزینه
                    داشته باشد.
                  </p>
                  <label className="flex items-center gap-2 py-2">
                    سقف تحلیل{" "}
                    <select
                      className="select w-auto"
                      disabled={initializationPending}
                      value={cap}
                      onChange={(e) =>
                        setCap(
                          profileCaps.find(
                            (n) => String(n) === e.target.value,
                          ) ?? 300,
                        )
                      }
                    >
                      {profileCaps.map((n) => (
                        <option key={n} value={n}>
                          {n.toLocaleString("fa")} اعتبار
                        </option>
                      ))}
                    </select>
                  </label>
                  {!brain.data.updated && (
                    <label className="flex items-center gap-2 min-h-11">
                      <input
                        type="checkbox"
                        checked={memory}
                        disabled={initializationPending}
                        onChange={(e) => includeMemory(e.target.checked)}
                      />
                      ساخت حافظهٔ سایت با حداکثر ۴ اعتبار اضافه
                    </label>
                  )}
                  <button
                    type="button"
                    className="btn btn-primary min-h-11 h-auto"
                    disabled={initializationPending}
                    onClick={() => initializeContext()}
                  >
                    {initializationPending
                      ? "در حال تحلیل…"
                      : "شروع با سقف " +
                        (
                          cap + (memory ? INITIAL_BRAIN_BATCHES : 0)
                        ).toLocaleString("fa") +
                        " اعتبار"}
                  </button>
                </details>
              ) : brain.data && !brain.data.domain ? (
                <a
                  className="btn btn-outline"
                  href={"/p/" + projectId + "/settings"}
                >
                  ثبت دامنه برای تحلیل
                </a>
              ) : null}
              {analysis?.receipt && (
                <p role="status">
                  {analysis.receipt.partial
                    ? "شناخت‌نامه آماده شد. حافظه کامل نشد."
                    : "تحلیل تکمیل شد."}{" "}
                  مصرف این اجرا {analysis.receipt.charged.toLocaleString("fa")}{" "}
                  اعتبار
                </p>
              )}
            </div>
            {initializationError && (
              <p role="alert" className="text-error text-sm">
                {getStandardErrorMessage(
                  initializationFailure,
                  "تحلیل انجام نشد. می‌توانید اطلاعات را دستی تکمیل کنید.",
                )}
              </p>
            )}
            {review && <RevisionReview projectId={projectId} input={review} />}
            <ProseSections
              onSaved={(next, key) =>
                setReview(revisionInput(context, next, key))
              }
              projectId={projectId}
              sections={context.sections}
              profile={context.profile}
            />
          </main>
          <aside className="space-y-4 min-w-0">
            <h2 className="font-bold text-base px-1">گزارش تحلیل و حافظه</h2>
            {!review && <RevisionReview projectId={projectId} />}
            {context.profile && (
              <details className="rounded-2xl border border-base-300 bg-base-100 px-4 py-2">
                <summary className="cursor-pointer min-h-11 content-center font-semibold text-primary">
                  صفحات بررسی‌شده (
                  {context.profile.pages.length.toLocaleString("fa")})
                </summary>
                {context.profile.pages.map((page, i) => (
                  <div
                    className="border-t border-base-300 py-3 space-y-1 text-sm leading-6 wrap-anywhere"
                    key={i}
                  >
                    <a
                      className="link link-primary"
                      href={page.url}
                      target="_blank"
                      rel="noreferrer"
                    >
                      {page.title}
                    </a>
                    <p>
                      {[page.primary, ...page.secondary].join("، ")}
                      {page.uncertain ? " · نیازمند بررسی" : ""}
                    </p>
                    <small>{page.quote}</small>
                  </div>
                ))}
              </details>
            )}
            <div className="rounded-2xl bg-base-100">
              <ProjectBrainPanel projectId={projectId} />
            </div>
          </aside>
        </div>
      </div>
      <div
        hidden={view !== "rivals"}
        className="rounded-2xl border border-base-300 bg-base-100 p-4 sm:p-6"
      >
        <CompetitorsSection
          projectId={projectId}
          competitors={context.competitors}
        />
      </div>
      <div
        hidden={view !== "pages"}
        className="space-y-4 [&>*]:rounded-2xl [&>*]:border [&>*]:border-base-300 [&>*]:bg-base-100 [&>*]:p-4"
      >
        <ImportantPagesFromGsc
          projectId={projectId}
          keyPages={context.keyPages}
          onEditPage={(pageId) => {
            setEditingPageId(pageId);
            document.getElementById("project-key-pages")?.scrollIntoView({
              behavior: "smooth",
              block: "start",
            });
          }}
        />
        <div id="project-key-pages" className="scroll-mt-6">
          <KeyPagesSection
            projectId={projectId}
            keyPages={context.keyPages}
            editingId={editingPageId}
            onEditingIdChange={setEditingPageId}
          />
        </div>
      </div>
      <div
        hidden={view !== "more"}
        className="space-y-4 [&>*]:rounded-2xl [&>*]:border [&>*]:border-base-300 [&>*]:bg-base-100 [&>*]:p-4"
      >
        <CustomSections
          projectId={projectId}
          customSections={context.customSections}
        />

        <ResearchLog projectId={projectId} researchLog={context.researchLog} />
      </div>
    </div>
  );
}

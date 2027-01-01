import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { liveInput } from "@/shared/liveWriting";
import { writingOptions } from "@/serverFunctions/liveWriting";
import type { ProjectEditorState } from "./useProjectEditor";
import type { Prepared } from "./EditorialPlan";
import type { restore } from "./ReportDetails";
export function useStoredRunId(key: string) {
  return useState(() => {
    try {
      return localStorage.getItem(key + ":run") ?? "";
    } catch {
      return "";
    }
  });
}
function parseSourceNotes(source: string) {
  return source
    .trim()
    .split("\n")
    .filter(Boolean)
    .map((row) => {
      const [url, ...rest] = row.trim().split(/\s+/);
      return { url, note: rest.join(" ") };
    });
}

export function canRequestPatch(runId: string, key: string) {
  try {
    return !!runId && !localStorage.getItem(key + ":beforePatch");
  } catch {
    return false;
  }
}
export function useWritingOptions(projectId: string) {
  return useQuery({
    queryKey: ["writing-options", projectId],
    queryFn: () => writingOptions({ data: { projectId } }),
    retry: false,
  });
}

export function WritingMode({
  paused,
  deep,
  saved,
}: {
  paused: boolean;
  deep: boolean;
  saved: boolean;
}) {
  return (
    <>
      {" "}
      <h2 className="font-bold text-base">نگارش و اصلاح خودکار مقاله</h2>
      <p className="text-sm" role="status">
        {paused
          ? "نگارش موقتاً متوقف است."
          : deep
            ? "نقد عمیق"
            : saved
              ? "بازبینی پیش‌نویس"
              : "حالت استاندارد"}
      </p>
      <p>اصلاحات با متن اولیه مقایسه می‌شوند. مقاله به وردپرس ارسال نمی‌شود.</p>
    </>
  );
}

export function prepareRun({
  e,
  saved,
  source,
  prepared,
  deep,
  options,
}: {
  e: ProjectEditorState;
  saved: ReturnType<typeof restore>;
  source: string;
  prepared?: Prepared;
  deep: boolean;
  options: ReturnType<typeof useWritingOptions>;
}) {
  const sources =
    saved?.references ?? prepared?.sources ?? parseSourceNotes(source);
  const plan = saved?.plan
    ? {
        ...saved.plan,
        ...(saved.plan.kind
          ? {
              settings: {
                ...(saved.plan.settings ?? e.settings),
                length: e.settings.length,
                min: e.settings.min,
                max: e.settings.max,
              },
            }
          : {}),
      }
    : prepared?.plan;

  const input = {
    projectId: e.projectId,
    mode: saved ? "quick" : deep ? "deep" : "standard",
    deepOptIn: deep,
    existing: saved?.answer.result.draft,
    title: e.title,
    keyword: e.keyword,
    brief: e.brief,
    sources,
    plan,
  };
  const paused = !!options.data?.paused;
  const ready =
    !paused &&
    !!plan &&
    !!options.data?.enabled &&
    liveInput.safeParse({
      ...input,
      requestId: "00000000-0000-4000-8000-000000000000",
    }).success;
  return { plan, sources, input, ready, paused };
}

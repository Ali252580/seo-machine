import { useMutation, useQuery } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import { Suspense, useState, useRef } from "react";
import { Brain, Loader2, Plus } from "lucide-react";
import { createSamSession } from "@/serverFunctions/sam";
import {
  invalidateSamSessions,
  samSessionsQueryOptions,
} from "@/client/features/sam/samQueries";
import { useSamAccess } from "./useSamAccess";
import { SamSetupGate } from "./SamSetupGate";
import { SamConversation } from "./SamConversation";
import { SamVercelConversation } from "./SamVercelConversation";
import { SamStartPanel } from "./SamStartPanel";
import { ChatComposer } from "./ChatComposer";
import { SAM_TASKS, samSessionTitle, type SamTask } from "@/shared/samTasks";

/**
 * The SAM route's content: the active conversation, full-width. The chat
 * history list lives in the sidebar; the session-free route is the start page.
 */
export function SamChat({
  projectId,
  activeSessionId,
  initialTask,
}: {
  projectId: string;
  activeSessionId: string | undefined;
  initialTask?: SamTask;
}) {
  const navigate = useNavigate();
  const access = useSamAccess(projectId);
  const sessionsQuery = useQuery(samSessionsQueryOptions(projectId));
  const sessions = sessionsQuery.data ?? [];

  const [draft, setDraft] = useState<{ text: string } | null>(() =>
    initialTask ? { text: SAM_TASKS[initialTask] } : null,
  );
  const pending = useRef<{ id: string; text: string } | null>(null);
  const locked = useRef(false);
  const takeFirstMessage = (id: string) => {
    if (pending.current?.id !== id) return;
    const text = pending.current.text;
    pending.current = null;
    return text;
  };
  const createSession = useMutation({
    mutationFn: async (text: string) => {
      if (!text.trim()) throw Error("Empty message");
      return createSamSession({ data: { projectId } });
    },
    retry: false,
    onError: (_err, text) => {
      locked.current = false;
      setDraft({ text });
    },
  });
  function start(text: string) {
    if (!text.trim() || locked.current) return;
    locked.current = true;
    createSession.mutate(text, {
      onSuccess: ({ id }) => {
        locked.current = false;
        pending.current = { id, text };
        setDraft(null);
        invalidateSamSessions(projectId);
        void navigate({
          to: "/p/$projectId/sam",
          params: { projectId },
          search: { s: id },
        });
      },
    });
  }

  // Wait for the server capability check before opening a chat connection.
  // A key alone cannot make the Cloudflare transport run on Vercel.
  if (access.isChecking) {
    return (
      <div
        className="flex h-full items-center justify-center"
        role="status"
        aria-label="در حال بررسی عامل هوشمند"
      >
        <Loader2 className="size-5 animate-spin text-base-content/40" />
      </div>
    );
  }
  if (access.showSetupGate) {
    return (
      <div className="overflow-auto px-4 py-4 md:px-6">
        <div className="mx-auto max-w-3xl">
          <SamSetupGate
            reason={access.reason}
            isRefetching={access.isRefetching}
            onRetry={access.onRetry}
          />
        </div>
      </div>
    );
  }

  if (activeSessionId) {
    const activeTitle = sessions.find(
      (session) => session.id === activeSessionId,
    )?.title;
    return (
      <div className="flex h-full min-h-0 flex-col">
        {/* Session title + the shortest path to inspect or correct the shared
            memory SAM reads and writes during the conversation. */}
        <div className="flex flex-col gap-2 border-b border-base-300 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between">
          <span className="min-w-0 truncate text-sm font-medium text-base-content/80">
            {samSessionTitle(activeTitle ?? "گفت‌وگوی سئو")}
          </span>
          <div className="sam-quick-actions flex flex-wrap items-center gap-3">
            <Link
              to="/p/$projectId/sam"
              params={{ projectId }}
              search={{}}
              className="shrink-0 text-xs text-primary hover:underline"
            >
              شروع گفت‌وگوی جدید
            </Link>
            <Link
              to="/p/$projectId/content"
              params={{ projectId }}
              className="text-xs text-primary hover:underline"
            >
              نگارش مقاله
            </Link>
            <Link
              to="/p/$projectId/context"
              params={{ projectId }}
              className="flex shrink-0 items-center gap-1.5 text-xs text-base-content/60 transition-colors hover:text-base-content"
            >
              <Brain className="size-3.5" />
              زمینهٔ پروژه
            </Link>
          </div>
        </div>
        <div className="flex min-h-0 flex-1">
          {/* useAgentChat suspends while it fetches the session's history; this
              boundary keeps that suspension inside the chat panel instead of
              letting it bubble up and swap out the whole shell — which read as
              a full page refresh on every session switch. */}
          <Suspense
            fallback={
              <div className="flex flex-1 items-center justify-center">
                <Loader2 className="size-5 animate-spin text-base-content/40" />
              </div>
            }
          >
            {access.runtime === "vercel" ? (
              <SamVercelConversation
                key={activeSessionId}
                projectId={projectId}
                sessionId={activeSessionId}
                takeFirstMessage={takeFirstMessage}
                initialTask={initialTask}
              />
            ) : (
              <SamConversation
                key={activeSessionId}
                projectId={projectId}
                sessionId={activeSessionId}
                takeFirstMessage={takeFirstMessage}
                initialTask={initialTask}
              />
            )}
          </Suspense>
        </div>
      </div>
    );
  }

  return (
    <div dir="rtl" className="h-full overflow-auto px-4 py-6 sm:px-6 sm:py-10">
      <div className="mx-auto max-w-3xl space-y-5">
        <SamStartPanel
          projectId={projectId}
          busy={createSession.isPending}
          onPick={(task) => setDraft({ text: SAM_TASKS[task] })}
        />
        {draft ? (
          <div className="sticky bottom-0 bg-base-100 py-3">
            <ChatComposer
              draft={draft}
              busy={createSession.isPending}
              onSend={start}
            />
          </div>
        ) : (
          <button
            type="button"
            className="btn btn-primary btn-sm gap-1"
            disabled={createSession.isPending}
            onClick={() => setDraft({ text: "" })}
          >
            {createSession.isPending ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <Plus className="size-4" />
            )}
            سؤال دیگری دارم
          </button>
        )}
        {createSession.isError && (
          <p role="alert" className="text-sm text-error">
            گفت‌وگوی جدید ساخته نشد. دوباره تلاش کنید.
          </p>
        )}
      </div>
    </div>
  );
}

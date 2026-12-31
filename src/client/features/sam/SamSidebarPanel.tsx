import { useState } from "react";
import { useLocation, useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Archive, Loader2, Plus } from "lucide-react";
import { archiveSamSession } from "@/serverFunctions/sam";
import { samSessionTitle } from "@/shared/samTasks";
import {
  invalidateSamSessions,
  samSessionsQueryOptions,
} from "@/client/features/sam/samQueries";

const relativeTime = new Intl.RelativeTimeFormat("fa-IR", {
  numeric: "auto",
  style: "short",
});
// Timestamps come back as UTC from both backends: D1 as "YYYY-MM-DD HH:MM:SS"
// (no zone marker), Postgres as ISO-8601 with a trailing Z.
function ageLabel(timestamp: string): string {
  const iso = timestamp.includes("T") ? timestamp : `${timestamp}Z`;
  const then = new Date(iso.replace(" ", "T")).getTime();
  if (Number.isNaN(then)) return "";
  const minutes = Math.max(0, Math.floor((Date.now() - then) / 60_000));
  if (minutes < 60) return relativeTime.format(-minutes, "minute");
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return relativeTime.format(-hours, "hour");
  return relativeTime.format(-Math.floor(hours / 24), "day");
}

/**
 * The sidebar's Chat tab: the active project's chat history plus a new-chat
 * button. Selecting (or creating) a session navigates to the SAM route; the
 * conversation itself renders in the main content panel.
 */
export function SamSidebarPanel({
  projectId,
  onNavigate,
}: {
  projectId: string;
  onNavigate?: () => void;
}) {
  const navigate = useNavigate();
  const location = useLocation();
  const activeSessionId = (location.search as { s?: string }).s;

  const sessionsQuery = useQuery(samSessionsQueryOptions(projectId));
  const [search, setSearch] = useState("");
  const list = sessionsQuery.data ?? [];
  const sessions = list.filter((s) =>
    samSessionTitle(s.title)
      .toLocaleLowerCase()
      .includes(search.trim().toLocaleLowerCase()),
  );

  const goToSession = (sessionId: string | undefined) => {
    void navigate({
      to: "/p/$projectId/sam",
      params: { projectId },
      search: sessionId ? { s: sessionId } : {},
    });
    onNavigate?.();
  };

  const archiveSession = useMutation({
    mutationFn: (sessionId: string) =>
      archiveSamSession({ data: { sessionId } }),
    onSuccess: (_result, sessionId) => {
      invalidateSamSessions(projectId);
      if (sessionId === activeSessionId) {
        goToSession(list.find((s) => s.id !== sessionId)?.id);
      }
    },
  });

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="px-2 pb-1">
        {/* Ghost row styled like a list item so the sidebar header doesn't
            stack three heavy full-width controls. */}
        <button
          type="button"
          className="btn btn-ghost btn-sm btn-block justify-start gap-2 font-normal text-base-content/70 hover:text-base-content"
          onClick={() => goToSession(undefined)}
        >
          <Plus className="size-4" />
          گفت‌وگوی جدید
        </button>
      </div>

      {list.length > 1 && (
        <div className="px-2 pb-2">
          <input
            type="search"
            aria-label="جست‌وجوی گفت‌وگوها"
            placeholder="جست‌وجوی گفت‌وگوها"
            className="input w-full"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
      )}
      <div className="min-h-0 flex-1 overflow-y-auto px-2 py-1">
        {sessionsQuery.isLoading ? (
          <div className="flex justify-center py-6 text-base-content/50">
            <Loader2 className="size-4 animate-spin" />
          </div>
        ) : !sessions.length && search.trim() ? (
          <p className="p-3 text-sm">گفت‌وگویی پیدا نشد.</p>
        ) : sessions.length === 0 ? (
          <p className="px-2 py-6 text-center text-xs text-base-content/50">
            هنوز گفت‌وگویی ندارید. یکی بسازید.
          </p>
        ) : (
          sessions.map((session) => {
            const isActive = session.id === activeSessionId;
            return (
              <div
                key={session.id}
                className={`group flex items-center gap-1 rounded-md px-1 ${
                  isActive ? "bg-base-300/50" : "hover:bg-base-300/40"
                }`}
              >
                <button
                  type="button"
                  title={samSessionTitle(session.title)}
                  onClick={() => goToSession(session.id)}
                  className="min-w-0 flex-1 truncate px-2 py-1.5 text-start text-sm text-base-content/80"
                >
                  {samSessionTitle(session.title)}
                </button>
                <span className="shrink-0 text-xs text-base-content/40 group-hover:hidden">
                  {ageLabel(session.updatedAt)}
                </span>
                <button
                  type="button"
                  aria-label="بایگانی گفت‌وگو"
                  className="btn btn-ghost btn-xs btn-square hidden group-hover:inline-flex"
                  disabled={archiveSession.isPending}
                  onClick={() => archiveSession.mutate(session.id)}
                >
                  <Archive className="size-3.5 text-base-content/50" />
                </button>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}

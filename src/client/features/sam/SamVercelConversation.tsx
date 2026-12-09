import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { Markdown } from "@/client/components/Markdown";
import {
  ArticleChatPreview,
  ArticleRequest,
} from "@/client/features/content/ArticleChatContent";
import {
  articlePreviewHtml,
  articleRequestSummary,
} from "@/client/features/content/articleChatUtils";
import { ChatComposer } from "./ChatComposer";
import {
  getSamVercelMessages,
  sendSamVercelMessage,
} from "@/serverFunctions/samVercel";
import { invalidateSamSessions } from "./samQueries";
import { getStandardErrorMessage } from "@/client/lib/error-messages";
import { SAM_TASKS, type SamTask } from "@/shared/samTasks";
import { SamStartPanel } from "./SamStartPanel";

export function SamVercelConversation({
  projectId,
  sessionId,
  initialTask,
}: {
  projectId: string;
  sessionId: string;
  initialTask?: SamTask;
}) {
  const queryClient = useQueryClient();
  const queryKey = ["samVercelMessages", projectId, sessionId];
  const scrollRef = useRef<HTMLDivElement>(null);
  const [pendingText, setPendingText] = useState<string | null>(null);
  const [draft, setDraft] = useState(() =>
    initialTask ? { text: SAM_TASKS[initialTask] } : undefined,
  );
  const messagesQuery = useQuery({
    queryKey,
    queryFn: () => getSamVercelMessages({ data: { projectId, sessionId } }),
  });
  const send = useMutation({
    mutationFn: (text: string) =>
      sendSamVercelMessage({ data: { projectId, sessionId, text } }),
    onSuccess: () => {
      setPendingText(null);
      void queryClient.invalidateQueries({ queryKey });
      invalidateSamSessions(projectId);
    },
    onError: () => {
      setPendingText(null);
      void queryClient.invalidateQueries({ queryKey });
    },
  });
  const messages = messagesQuery.data;

  useEffect(() => {
    const pane = scrollRef.current;
    if (pane) pane.scrollTop = pane.scrollHeight;
  }, [messages, pendingText]);

  const sendText = (text: string) => {
    setPendingText(text);
    send.mutate(text);
  };

  return (
    <div dir="rtl" className="flex min-w-0 flex-1 flex-col">
      <div ref={scrollRef} className="min-h-0 flex-1 overflow-y-auto px-5 py-6">
        <div className="mx-auto max-w-2xl space-y-4">
          {messagesQuery.isPending && (
            <div className="flex justify-center" role="status">
              <Loader2 className="size-5 animate-spin" />
            </div>
          )}
          {messagesQuery.isError && (
            <p className="text-sm text-error">تاریخچهٔ گفت‌وگو دریافت نشد.</p>
          )}
          {messages?.length === 0 && !send.isPending && (
            <SamStartPanel
              projectId={projectId}
              onPick={(task) => setDraft({ text: SAM_TASKS[task] })}
            />
          )}
          {messages?.map((message) => (
            <div
              key={message.id}
              className={
                message.role === "user"
                  ? "mr-auto max-w-[85%] rounded-2xl bg-primary p-3 text-primary-content"
                  : "max-w-full rounded-2xl bg-base-200 p-4 text-base-content"
              }
            >
              {message.role === "user" ? (
                articleRequestSummary(message.content) ? (
                  <ArticleRequest text={message.content} />
                ) : (
                  <p className="whitespace-pre-wrap break-words text-sm">
                    {message.content}
                  </p>
                )
              ) : articlePreviewHtml(message.content) ? (
                <ArticleChatPreview
                  text={message.content}
                  projectId={projectId}
                />
              ) : (
                <Markdown>{message.content}</Markdown>
              )}
            </div>
          ))}
          {pendingText && (
            <div className="space-y-3" role="status">
              <div className="mr-auto max-w-[85%] rounded-2xl bg-primary p-3 text-sm text-primary-content">
                {articleRequestSummary(pendingText) ? (
                  <ArticleRequest text={pendingText} />
                ) : (
                  pendingText
                )}
              </div>
              <p className="flex items-center gap-2 text-sm text-base-content/60">
                <Loader2 className="size-4 animate-spin" />
                SAM در حال بررسی است…
              </p>
            </div>
          )}
          {send.isError && (
            <div className="alert alert-error text-sm" role="alert">
              <span>
                {getStandardErrorMessage(send.error, "پاسخ SAM دریافت نشد.")}{" "}
                درخواست خودکار تکرار نمی‌شود تا هزینهٔ دوباره ایجاد نشود.
              </span>
            </div>
          )}
        </div>
      </div>
      <div className="shrink-0 border-t border-base-300 px-5 py-3">
        <div className="mx-auto max-w-2xl">
          <ChatComposer
            busy={send.isPending}
            onSend={sendText}
            draft={messages?.length === 0 ? draft : undefined}
            placeholder="از SAM دربارهٔ سئوی پروژه بپرسید…"
          />
        </div>
      </div>
    </div>
  );
}

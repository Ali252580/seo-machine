import { useQueryClient, useMutation } from "@tanstack/react-query";
import { useNavigate, Link } from "@tanstack/react-router";
import { actOnDecision } from "@/serverFunctions/decisions";
export const labels: Record<string, string> = {
  assigned: "به من واگذار شد",
  approved: "تأیید شده",
  rejected: "رد شده",
  verifying: "در حال سنجش",
  cancelled: "لغو شده",
  verified: "بهبود مشاهده شد",
  no_change: "بدون تغییر روشن",
  regression: "افت مشاهده شد",
};
export function DecisionActions({
  projectId,
  id,
  snapshot,
  revision = 0,
  decision,
  technical = false,
  source = "proposal",
}: {
  projectId: string;
  id: string;
  snapshot: string;
  revision?: number;
  decision?: string;
  technical?: boolean;
  source?: "proposal" | "gsc";
}) {
  const client = useQueryClient();
  const navigate = useNavigate();
  const action = useMutation({
    mutationFn: (
      act: "approve" | "reject" | "assign" | "done" | "recheck" | "cancel",
    ) =>
      actOnDecision({
        data: { projectId, source, id, snapshot, revision, action: act },
      }),
    onSuccess: async (result) => {
      await client.invalidateQueries({ queryKey: ["decisions", projectId] });
      await client.invalidateQueries({
        queryKey: ["dashboardRecommendations", projectId],
      });
      if (result.state === "approved")
        await navigate({
          to: "/p/$projectId/content",
          params: { projectId },
          search: { automationRef: result.id },
        });
    },
  });
  const current = action.data?.state ?? decision;
  const button = (act: Parameters<typeof action.mutate>[0], label: string) => (
    <button
      type="button"
      className={
        "btn btn-sm min-h-11 " +
        (act === "approve"
          ? "btn-primary btn-soft w-full sm:w-auto"
          : act === "reject" || act === "cancel"
            ? "btn-ghost text-error"
            : "btn-outline")
      }
      disabled={action.isPending}
      onClick={() => action.mutate(act)}
    >
      {label}
    </button>
  );
  return (
    <div
      className={
        "flex flex-wrap items-center gap-2 text-sm max-sm:[&>.btn]:grow " +
        (source === "proposal"
          ? "mt-4 border-t border-base-200 pt-3"
          : "w-full sm:w-auto")
      }
    >
      {current && <span>{labels[current]}</span>}
      {current === "approved" && (
        <Link
          to="/p/$projectId/content"
          params={{ projectId }}
          search={{ automationRef: action.data?.id ?? snapshot }}
          className="btn btn-sm min-h-11"
        >
          باز کردن ویرایشگر
        </Link>
      )}
      {!technical && !current && button("approve", "تأیید و باز کردن ویرایشگر")}
      {source === "proposal" && (
        <>
          {!current && button("assign", "واگذاری به من")}
          {!current && button("reject", "رد پیشنهاد")}
          {(current === "approved" || current === "assigned") &&
            button("done", "تغییر را انجام دادم")}
          {current === "verifying" &&
            button(
              "recheck",
              technical ? "بازآزمایی همین صفحه" : "سنجش دو دورهٔ ۲۸ روزه",
            )}
          {current === "verifying" && (
            <span className="text-xs">
              {technical
                ? "برای تأیید فنی، شاهد ممیزی را بازآزمایی کنید."
                : "پس از نهایی شدن دوره و با نمونهٔ کافی · مقایسه علت را ثابت نمی‌کند."}
            </span>
          )}
          {current && current !== "cancelled" && button("cancel", "لغو پیگیری")}
        </>
      )}
      {action.isError && (
        <span role="alert">شواهد، نسخه یا دسترسی را دوباره بررسی کنید.</span>
      )}
    </div>
  );
}

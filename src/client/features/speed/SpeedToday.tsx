import { useQuery, useQueryClient, useMutation } from "@tanstack/react-query";
import {
  speedToday,
  speedCommand,
  type SpeedOp,
} from "@/serverFunctions/speed";
import { speedHref } from "@/shared/speed/model";
import { deviceName, address, type Send, type Report } from "./format";
import { Gauge } from "lucide-react";
export function useSpeedChange(projectId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (command: SpeedOp) =>
      speedCommand({ data: { projectId, command } }),
    onSuccess: async () => {
      await Promise.all(
        [
          ["speed", projectId],
          ["speedToday", projectId],
          ["speedSummary", projectId],
          ["decisions", projectId],
          ["billing-account"],
        ].map((queryKey) => client.invalidateQueries({ queryKey })),
      );
    },
  });
}
type Task = Report["actions"][number];
const names: Record<string, string> = {
  pending: "در انتظار واگذاری",
  assigned: "واگذار شد",
  verifying: "منتظر بازآزمایی",
  verified: "تأیید شد",
  cancelled: "لغو شد",
};
export const open = (d: Task) =>
  !["verified", "cancelled", "rejected"].includes(d.state);
export function TaskActions({
  task,
  send,
  busy,
  manage,
}: {
  task: Task;
  send: Send;
  busy: boolean;
  manage: boolean;
}) {
  const action = (
    op: "assign" | "done" | "verify" | "cancel",
    title: string,
  ) => (
    <button
      type="button"
      disabled={busy}
      className="btn btn-sm min-h-11"
      onClick={() =>
        send({ op: "action", id: task.id, revision: task.revision, action: op })
      }
    >
      {title}
    </button>
  );
  return (
    <div className="flex flex-wrap gap-2 items-center text-sm mt-2">
      <strong>{names[task.state]}</strong>
      {task.observation && <span>{task.observation}</span>}
      {manage && open(task) && (
        <>
          {task.state === "pending" && action("assign", "واگذاری به من")}
          {task.state === "assigned" && action("done", "تغییر را انجام دادم")}
          {task.state === "verifying" &&
            task.observation === "در بازآزمایی دیده نشد" &&
            action("verify", "تأیید و بستن اقدام")}
          {action("cancel", "لغو پیگیری")}
        </>
      )}
    </div>
  );
}
export function SpeedToday({
  projectId,
  compact = false,
}: {
  projectId: string;
  compact?: boolean;
}) {
  const q = useQuery({
    queryKey: ["speedToday", projectId],
    queryFn: () => speedToday({ data: { projectId } }),
    staleTime: 30000,
    retry: false,
  });
  const change = useSpeedChange(projectId);
  const tasks = q.data?.actions.filter(open) ?? [];
  const alerts = q.data?.openCount ?? 0;
  if (!tasks.length && !alerts) return null;
  return (
    <section
      className="my-3 border border-base-300 rounded-xl p-3 text-sm leading-7"
      aria-label="اقدام‌های سرعت سایت"
    >
      <h3 className="flex gap-2 items-center font-bold">
        <Gauge size={17} aria-hidden />
        سرعت سایت
      </h3>
      {alerts > 0 && (
        <a
          className="link link-primary flex min-h-11 items-center"
          href={
            "/p/" + encodeURIComponent(projectId) + "/recommendations#speed"
          }
        >
          {alerts.toLocaleString("fa-IR")} هشدار باز کندی ·{" "}
          {(q.data?.unread ?? 0).toLocaleString("fa-IR")} خوانده‌نشده · مشاهدهٔ
          گزارش
        </a>
      )}
      {tasks.slice(0, compact ? 2 : tasks.length).map((a) => (
        <div className="border-t border-base-200 mt-2 pt-2" key={a.id}>
          <strong>
            {a.title} · {deviceName(a.speed.device)}
          </strong>
          <bdi
            dir="ltr"
            className="block truncate text-left text-base-content/75"
            title={address(a.page)}
          >
            {address(a.page)}
          </bdi>
          <div className="flex flex-wrap items-center gap-3">
            <a
              className="link text-primary"
              href={speedHref(
                projectId,
                a.speed.page,
                a.speed.device,
                a.speed.proof[0],
                a.speed.finding,
              )}
            >
              مشاهدهٔ شاهد
            </a>
            <a
              className="link text-primary"
              href={speedHref(projectId, a.speed.page, a.speed.device)}
            >
              آخرین نتیجه و بازآزمایی
            </a>
          </div>
          {!compact && (
            <TaskActions
              task={a}
              manage={!!q.data?.canManage}
              send={change.mutate}
              busy={change.isPending}
            />
          )}
        </div>
      ))}
      {change.isError && (
        <p role="alert">ثبت تغییر ممکن نشد. نسخه و سطح دسترسی را بررسی کنید.</p>
      )}
    </section>
  );
}

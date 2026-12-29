import { useMutation, useQueryClient } from "@tanstack/react-query";
import { setLiveAccess } from "@/serverFunctions/liveRank";
import type { AdminBillingOverview } from "@/server/billing/admin-overview";

export function LiveRankSwitch({
  row,
}: {
  row: AdminBillingOverview["users"][number];
}) {
  const client = useQueryClient();
  const save = useMutation({
    mutationFn: (enabled: boolean) =>
      setLiveAccess({ data: { accountId: row.id, enabled } }),
    onSuccess: async () => {
      await Promise.all([
        client.invalidateQueries({ queryKey: ["platform-admin-billing"] }),
        client.invalidateQueries({ queryKey: ["live-rank-access"] }),
      ]);
    },
  });
  if (row.liveRankAdmin)
    return <span className="badge badge-sm badge-primary">مدیر پلتفرم</span>;
  return (
    <>
      <label className="flex items-center gap-2 whitespace-nowrap">
        <input
          className="toggle toggle-sm toggle-primary"
          type="checkbox"
          role="switch"
          aria-label={"ردیابی رتبه زنده برای " + row.email}
          checked={!!row.liveRankEnabled}
          disabled={save.isPending}
          onChange={(e) => save.mutate(e.target.checked)}
        />
        {save.isPending
          ? "در حال ذخیره…"
          : row.liveRankEnabled
            ? "روشن"
            : "خاموش"}
      </label>
      {save.isError && (
        <span role="alert" className="text-error text-xs">
          تغییر دسترسی ذخیره نشد.
        </span>
      )}
    </>
  );
}

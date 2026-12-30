import { secondaryAction } from "./actions";
import { filtersSchema } from "@/shared/visibility/filters";
import { useMutation } from "@tanstack/react-query";
import { exportVisibility } from "@/serverFunctions/visibility";
import type { Filters } from "@/shared/visibility/filters";
import { downloadCsv } from "@/client/lib/csv";
export function Export({
  id,
  projectId,
  filters,
}: {
  id: string;
  projectId: string;
  filters: Filters;
}) {
  const file = useMutation({
    mutationFn: () =>
      exportVisibility({
        data: { id, projectId, filters: filtersSchema.parse(filters) },
      }),
    onSuccess: (csv) => downloadCsv("ai-visibility.csv", "\ufeff" + csv),
  });
  return (
    <>
      <button
        disabled={file.isPending}
        className={secondaryAction}
        onClick={() => file.mutate()}
      >
        دانلود گزارش فیلترشده
      </button>
      {file.isError && (
        <span role="alert">دریافت خروجی مجاز یا ممکن نیست.</span>
      )}
    </>
  );
}

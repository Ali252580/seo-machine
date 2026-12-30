import { useQuery, useMutation } from "@tanstack/react-query";
import { useState } from "react";
import type { DirectoryResult } from "@/server/billing/admin-directory";
import { getViews, changeView } from "@/serverFunctions/growth";
import { viewFilters } from "@/shared/growth";
export function SavedViews({
  filters,
  account,
}: {
  filters: DirectoryResult["directory"];
  account?: string;
}) {
  const views = useQuery({
    queryKey: ["platform-admin-billing", account, "views"],
    queryFn: () => getViews(),
    gcTime: 0,
    retry: false,
  });
  const [name, setName] = useState("");
  const [deleting, setDeleting] = useState("");
  const change = useMutation({
    mutationFn: (data: Parameters<typeof changeView>[0]["data"]) =>
      changeView({ data }),
    onSuccess: async () => {
      setName("");
      setDeleting("");
      await views.refetch();
    },
  });
  const list = views.data?.filter((v) => v.filters.view === filters.view);
  return (
    <details className="min-w-0 px-2 sm:px-3 open:pb-3 bg-base-100 rounded-xl border border-base-300 text-sm">
      <summary className="cursor-pointer font-medium">
        نماهای خصوصی من ({list?.length.toLocaleString("fa-IR") ?? "…"})
      </summary>
      <p className="text-xs mt-3">
        ابتدا فیلترها را اعمال کنید. نمای ذخیره‌شده هر بار نتایج به‌روز را از
        صفحهٔ اول نمایش می‌دهد.
      </p>
      <form
        className="flex flex-wrap gap-2 my-3"
        onSubmit={(e) => {
          e.preventDefault();
          change.mutate({
            op: "add",
            filters: viewFilters.parse(filters),
            name,
          });
        }}
      >
        <input
          className="input input-sm"
          aria-label="نام نما"
          placeholder="نام نما"
          value={name}
          onChange={(e) => setName(e.target.value)}
          required
          maxLength={64}
        />
        <button
          className="btn btn-primary btn-sm"
          disabled={
            !name.trim() ||
            change.isPending ||
            !list ||
            list.some((v) => v.name === name.trim())
          }
        >
          ذخیرهٔ نمای فعلی
        </button>
      </form>
      {(views.isError || change.isError) && (
        <p role="alert">عملیات نماها انجام نشد. دوباره تلاش کنید.</p>
      )}
      {list?.map(({ id, name: title, filters: { view, ...params } }) => (
        <div className="flex flex-wrap items-center gap-2 py-1" key={id}>
          <a
            className="link link-primary"
            href={"/admin/" + view + "?" + new URLSearchParams(params)}
          >
            {title}
          </a>
          {deleting === id ? (
            <>
              <button
                disabled={change.isPending}
                className="btn btn-error btn-xs"
                onClick={() => change.mutate({ op: "remove", id })}
              >
                تأیید حذف نما
              </button>
              <button className="btn btn-xs" onClick={() => setDeleting("")}>
                انصراف
              </button>
            </>
          ) : (
            <button
              aria-label={"حذف نمای " + title}
              className="btn btn-ghost btn-xs"
              onClick={() => setDeleting(id)}
            >
              حذف
            </button>
          )}
        </div>
      ))}
    </details>
  );
}

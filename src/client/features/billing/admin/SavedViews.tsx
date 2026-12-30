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
    <div className="directory-dialog-content">
      <p className="text-sm text-base-content/75">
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
          className="input w-full sm:flex-1"
          aria-label="نام نما"
          placeholder="نام نما"
          value={name}
          onChange={(e) => setName(e.target.value)}
          required
          maxLength={64}
        />
        <button
          className="btn btn-primary w-full sm:w-auto"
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
      {views.isPending && <p role="status">در حال دریافت نماها…</p>}
      {list?.length === 0 && (
        <p className="bg-base-200 p-3 rounded-xl">
          هنوز نمایی ذخیره نکرده‌اید.
        </p>
      )}
      {list?.map(({ id, name: title, filters: { view, ...params } }) => (
        <div
          className="flex flex-wrap items-center justify-between gap-2 py-2 border-t border-base-300"
          key={id}
        >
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
              className="btn btn-ghost text-error"
              onClick={() => setDeleting(id)}
            >
              حذف
            </button>
          )}
        </div>
      ))}
    </div>
  );
}

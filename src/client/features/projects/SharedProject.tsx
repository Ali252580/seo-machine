import { useQuery } from "@tanstack/react-query";
import { getSharedReport } from "@/serverFunctions/projectGuest";
import { useLocation } from "@tanstack/react-router";
const n = (x: number) => x.toLocaleString("fa-IR");
const day = (s: string | null) =>
  s ? new Date(s).toLocaleDateString("fa-IR") : "—";
export function SharedProject({ uid }: { uid: string }) {
  const search = useLocation({ select: (l) => l.searchStr });
  const requested = new URLSearchParams(search).get("shared") ?? undefined;
  const result = useQuery({
    queryKey: ["shared-project", uid, requested],
    queryFn: () => getSharedReport({ data: { requested } }),
    gcTime: 0,
    retry: false,
    refetchInterval: 30000,
    refetchOnWindowFocus: "always",
  });
  if (result.isPending) return null;
  const data = result.data;
  if (!data || result.isError || Date.parse(data.expires) <= Date.now())
    return requested ? (
      <p className="alert" role="status">
        این گزارش در دسترس شما نیست.
      </p>
    ) : null;
  return (
    <section
      className="rounded-xl border border-primary/30 bg-base-100 p-4 space-y-3"
      data-ph-mask=""
      dir="rtl"
    >
      <div className="flex flex-wrap gap-2 items-center">
        <span className="badge badge-primary badge-soft">
          مهمان · فقط مشاهده
        </span>
        <strong>
          <bdi>{data.domain}</bdi>
        </strong>
        <span className="text-xs">تا {day(data.expires)}</span>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <h3 className="font-medium">ممیزی فنی</h3>
          {data.checks.map((r, i) => (
            <p key={i} className="text-sm py-1">
              {day(r.at)} · {n(r.pages)} صفحهٔ بررسی‌شده
            </p>
          ))}
          {!data.checks.length && <p>گزارشی برای نمایش وجود ندارد.</p>}
        </div>
        <div>
          <h3 className="font-medium">رتبه‌های ۱ تا ۱۰</h3>
          {data.history.map((r, i) => (
            <p key={i} className="text-sm py-1">
              {day(r.at)} · {n(r.top)} از {n(r.measured)} بررسی
            </p>
          ))}
          {!data.history.length && <p>گزارشی برای نمایش وجود ندارد.</p>}
        </div>
      </div>
    </section>
  );
}

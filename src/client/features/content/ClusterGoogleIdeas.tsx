import { LoadingStatus } from "@/client/components/LoadingStatus";
import { useQuery } from "@tanstack/react-query";
import { getClusterGoogleIdeas } from "@/serverFunctions/contentClusters";
import type { ContentCluster } from "@/shared/contentClusters";

export function ClusterGoogleIdeas({
  projectId,
  cluster,
}: {
  projectId: string;
  cluster: ContentCluster;
}) {
  const { pillar } = cluster;
  const query = useQuery({
    queryKey: ["clusterGoogleIdeas", projectId, pillar.url, pillar.title],
    queryFn: () =>
      getClusterGoogleIdeas({ data: { projectId, pillar: pillar.url } }),
    staleTime: 5 * 60_000,
    retry: false,
    refetchOnWindowFocus: false,
  });
  if (query.isPending)
    return (
      <p className="text-sm">
        <LoadingStatus>بررسی پیشنهادهای گوگل…</LoadingStatus>
      </p>
    );
  if (query.isError)
    return (
      <button
        type="button"
        className="btn btn-ghost btn-sm"
        onClick={() => void query.refetch()}
      >
        دریافت دوبارهٔ پیشنهادهای گوگل
      </button>
    );
  if (!query.data?.length) return null;
  return (
    <details open className="rounded-xl border border-base-300 p-3 text-sm">
      <summary className="cursor-pointer font-medium">
        پیشنهادهای گوگل برای این گروه (
        {query.data.length.toLocaleString("fa-IR")})
      </summary>
      <ul className="mt-2 divide-y divide-base-300">
        {query.data.map(({ phrase, action, page }) => {
          const target = page ?? (action === "section" ? pillar : undefined);
          return (
            <li
              key={phrase}
              className="flex flex-wrap items-center justify-between gap-2 py-2"
            >
              <div className="min-w-0 flex-1 basis-44">
                <p dir="auto" className="break-words">
                  {phrase}
                </p>
                {target && (
                  <p className="truncate text-xs opacity-70">
                    {page?.type ?? "صفحهٔ اصلی گروه"} · {target.title}
                  </p>
                )}
              </div>
              {action === "review" ? (
                <span className="text-xs opacity-70">
                  نیاز به بررسی ارتباط با سایت
                </span>
              ) : (
                <span className="text-xs opacity-70">
                  {target ? "پوشش در صفحهٔ موجود" : "زیرموضوع پیشنهادی"}
                </span>
              )}
            </li>
          );
        })}
      </ul>
    </details>
  );
}

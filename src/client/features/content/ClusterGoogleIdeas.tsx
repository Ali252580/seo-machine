import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { getClusterGoogleIdeas } from "@/serverFunctions/contentClusters";
import type { ContentCluster } from "@/shared/contentClusters";
import { contentTopicSearch } from "./contentWorkspaceData";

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
      <p className="text-xs opacity-70" role="status">
        بررسی پیشنهادهای گوگل…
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
    <details className="rounded-xl border border-base-300 p-3 text-sm">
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
                <Link
                  className="btn btn-sm btn-soft btn-primary"
                  to="/p/$projectId/content"
                  params={{ projectId }}
                  search={{
                    ...contentTopicSearch(phrase, target?.url),
                    title: target?.title ?? phrase,
                    brief: target
                      ? "بررسی و تکمیل پاسخ به «" +
                        phrase +
                        "» در همین صفحه، در صورت مرتبط بودن و نبود پاسخ کافی."
                      : undefined,
                  }}
                >
                  {target ? "بررسی و بهبود صفحه" : "بررسی زیرموضوع تازه"}
                </Link>
              )}
            </li>
          );
        })}
      </ul>
    </details>
  );
}

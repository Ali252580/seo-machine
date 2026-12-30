import { RevisionReview } from "./RevisionReview";
import { LoadingStatus } from "@/client/components/LoadingStatus";
import { linkPurpose, pageTypeLabel } from "@/shared/clusterPageType";
import { Link } from "@tanstack/react-router";
import { useMutation } from "@tanstack/react-query";
import { inspectClusterLinks } from "@/serverFunctions/contentClusters";
import {
  clusterLinkTargets,
  clusterLinkSources,
  type ContentCluster,
} from "@/shared/contentClusters";

export function ClusterLinkPlan({
  cluster,
  projectId,
}: {
  cluster: ContentCluster;
  projectId?: string;
}) {
  return (
    <details open className="mt-3 rounded-lg border border-base-300 p-3">
      <summary className="cursor-pointer font-medium">
        برنامهٔ سئو و لینک‌سازی این گروه
      </summary>
      <p className="my-3 text-sm text-base-content/70">
        ابتدا لینک‌های پیلار و سپس ارتباط زیرموضوع‌ها را بررسی کنید. این برنامه
        هنوز روی سایت اجرا نشده است.
      </p>
      <ol className="mb-4 list-decimal space-y-1 ps-5 text-sm leading-7">
        <li>
          برای «{cluster.pillar.title}» موضوع اصلی را مشخص کنید و بررسی کنید هر
          مقاله به پرسشی متفاوت پاسخ بدهد.
        </li>
        <li>
          پیوندهای دوطرفهٔ پیلار و صفحه‌ها را از فهرست زیر بررسی کنید. برای
          پیوندهای لازم، از پیش‌نویس صفحهٔ مبدأ استفاده کنید.
        </li>
        <li>
          پس از اعمال تغییر، کلیک‌ها و عبارت‌های پیلار را در دو بازهٔ هم‌طول
          مقایسه کنید.
        </li>
      </ol>
      {projectId && (
        <Link
          to="/p/$projectId/search-performance"
          params={{ projectId }}
          search={{ focusPage: cluster.pillar.url }}
          className="link link-primary mb-3 inline-block text-sm"
        >
          عملکرد پیلار در سرچ کنسول
        </Link>
      )}
      <ul className="max-h-96 space-y-4 overflow-y-auto">
        {clusterLinkSources(cluster).map((source) => (
          <li key={source.url} className="border-t border-base-200 pt-3">
            <p className="break-words font-medium">از: {source.title}</p>
            {projectId ? (
              <SourceLinkReview
                projectId={projectId}
                cluster={cluster}
                source={source}
              />
            ) : (
              <ul className="mt-2 space-y-1 ps-4 text-sm">
                {clusterLinkTargets(cluster, source.url).map((target) => (
                  <li key={target.url} className="break-words">
                    به:{" "}
                    <a
                      className="link"
                      href={target.url}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      {target.title}
                    </a>
                  </li>
                ))}
              </ul>
            )}
          </li>
        ))}
      </ul>
      <p className="mt-3 text-xs text-base-content/70">
        مبنای بازبینی متن و پیوندهای موجود،{" "}
        <a
          className="link"
          href="https://mohsentavoosi.com/p/automate-internal-links/"
          target="_blank"
          rel="noreferrer"
        >
          راهنمای محسن طاووسی
        </a>{" "}
        است.
      </p>
    </details>
  );
}

function SourceLinkReview({
  projectId,
  cluster,
  source,
}: {
  projectId: string;
  cluster: ContentCluster;
  source: ContentCluster["pillar"];
}) {
  const check = useMutation({
    mutationFn: () =>
      inspectClusterLinks({
        data: { projectId, pillar: cluster.pillar.url, source: source.url },
      }),
  });
  const targets = clusterLinkTargets(cluster, source.url);
  const evidence = new Map(check.data?.map((row) => [row.url, row]));
  return (
    <>
      <button
        type="button"
        className="btn btn-outline btn-sm mt-2"
        disabled={check.isPending}
        onClick={() => check.mutate()}
      >
        {check.isPending ? (
          <LoadingStatus>در حال خواندن صفحه…</LoadingStatus>
        ) : (
          "بررسی پیوندهای فعلی این صفحه"
        )}
      </button>
      {check.data && (
        <RevisionReview projectId={projectId} single={source.url} />
      )}
      {(check.isError || check.data === null) && (
        <p role="status" className="mt-2 text-sm text-base-content/70">
          محتوای اصلی صفحه برای بررسی خوانده نشد.
        </p>
      )}
      <ul className="mt-2 space-y-2 ps-4 text-sm">
        {targets.map((target) => {
          const item = evidence.get(target.url);
          const status =
            item?.status === "linked"
              ? "پیوند موجود است"
              : item?.status === "weak"
                ? "پیوند هست اما متن آن خالی یا مبهم است. متن همان پیوند را اصلاح کنید."
                : item?.status === "restricted"
                  ? "پیوند با ویژگی nofollow، sponsored یا ugc ثبت شده است. دلیل آن را بررسی کنید."
                  : item?.status === "review"
                    ? "انکر مشابه به مقصد دیگری می‌رود"
                    : item?.status === "missing"
                      ? item.context
                        ? "فرصت پیوند در متن زیر"
                        : "عبارت مرتبطی در متن پیدا نشد. فعلاً پیوند اضافه نکنید."
                      : "پیشنهاد برای بررسی";
          return (
            <li key={target.url} className="space-y-1 break-words">
              <p>
                به:{" "}
                <a
                  className="link"
                  href={target.url}
                  target="_blank"
                  rel="noreferrer"
                >
                  {target.title}
                </a>{" "}
                · {pageTypeLabel(target)}{" "}
                {linkPurpose(target) && " · " + linkPurpose(target)} · {status}
              </p>
              {item?.context && (
                <p className="text-base-content/70">{item.context}</p>
              )}
              {item?.status === "missing" && item.context && (
                <Link
                  to="/p/$projectId/content"
                  params={{ projectId }}
                  search={{
                    page: source.url,
                    title: source.title,
                    brief:
                      `پیوند داخلی به ${target.title} (${target.url}) را فقط در متن مرتبط پیشنهاد بده. ${linkPurpose(target)}  پیوند دستی موجود را حفظ کن.`.slice(
                        0,
                        400,
                      ),
                  }}
                  className="link link-primary"
                >
                  باز کردن پیش‌نویس صفحهٔ مبدأ
                </Link>
              )}
            </li>
          );
        })}
      </ul>
    </>
  );
}

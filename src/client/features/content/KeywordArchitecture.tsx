import { useMemo, useState } from "react";
import { useInfiniteQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Network } from "lucide-react";
import { getSavedKeywords } from "@/serverFunctions/keywords";
import { KeywordPlanBuilder } from "@/client/features/saved-keywords/KeywordPlanBuilder";
import { ExternalUrlCell } from "@/client/components/table/url";
import { getPersianCountryName } from "@/shared/keyword-locations";
import { formats } from "@/shared/keywordStrategy";
import type { KeywordPlan } from "@/shared/keywordPlan";
import type {
  ContentCluster,
  DiscoveredClusterPage,
} from "@/shared/contentClusters";
import { pageTypeOf, typeLabels } from "@/shared/clusterPageType";
import {
  suggestArchitecture,
  type ArchitectureBranch,
} from "@/shared/keywordArchitecture";

type Props = {
  projectId: string;
  plans: KeywordPlan[];
  domain: string;
  inventory: DiscoveredClusterPage[];
  clusters: ContentCluster[];
  canManage: boolean;
  onCreated: (id: string) => void;
};
const number = (n: number) => n.toLocaleString("fa-IR");
export function KeywordArchitecture(props: Props) {
  const [open, setOpen] = useState(false);
  return (
    <div className="rounded-xl border border-primary/20">
      <button
        type="button"
        aria-expanded={open}
        className="flex items-center gap-2 w-full text-start px-3 py-2 font-semibold text-primary"
        onClick={() => setOpen(!open)}
      >
        <Network aria-hidden className="size-4 shrink-0" />
        معماری پیشنهادی سایت
        <span className="ms-auto text-xs font-normal">
          {open ? "بستن" : "بررسی کلمات ذخیره‌شده"}
        </span>
      </button>
      {open && (
        <ArchitectureBody
          key={props.projectId}
          {...props}
          onCreated={(id) => {
            setOpen(false);
            props.onCreated(id);
          }}
        />
      )}
    </div>
  );
}
function ArchitectureBody({
  projectId,
  plans,
  inventory,
  domain,
  clusters,
  canManage,
  onCreated,
}: Props) {
  const query = useInfiniteQuery({
    queryKey: ["savedKeywords", projectId, "architecture"],
    initialPageParam: 1,
    queryFn: ({ pageParam }) =>
      getSavedKeywords({
        data: {
          projectId,
          page: pageParam,
          pageSize: 250,
          sort: "createdAt",
          order: "desc",
        },
      }),
    getNextPageParam: (last, pages) =>
      pages.length * 250 < last.totalCount ? pages.length + 1 : undefined,
    staleTime: 60000,
    retry: false,
  });
  const [review, setReview] = useState<ArchitectureBranch | null>(null);
  const architecture = useMemo(
    () =>
      suggestArchitecture({
        projectId,
        rows: query.data?.pages.flatMap((p) => p.rows) ?? [],
        plans,
        inventory,
        domain,
        clusters,
      }),
    [projectId, query.data, plans, inventory, domain, clusters],
  );
  const { proposals, unassigned, planned } = architecture;
  if (query.isPending)
    return (
      <p className="p-3 text-sm" role="status">
        بررسی موضوع‌ها…
      </p>
    );
  if (query.isError && !query.data)
    return (
      <button
        type="button"
        className="btn btn-sm"
        onClick={() => void query.refetch()}
      >
        دریافت دوبارهٔ کلمات
      </button>
    );
  const total = query.data?.pages[0]?.totalCount ?? 0;
  if (!total)
    return (
      <div className="p-3 text-sm">
        برای شروع، موضوع اصلی و عبارت‌های مرتبط را در{" "}
        <Link
          className="link link-primary"
          to="/p/$projectId/keywords"
          params={{ projectId }}
        >
          تحقیق کلمات کلیدی
        </Link>{" "}
        ذخیره کنید.
      </div>
    );
  return (
    <div className="px-3 pb-3 text-sm space-y-3">
      <div className="flex flex-wrap gap-2 justify-between items-center">
        <span>
          {number(proposals.length)} شاخهٔ پیشنهادی · {number(planned)} عبارت در
          برنامه‌های قبلی · {number(unassigned.length)} عبارت برای بررسی دستی
        </span>
        <Link
          className="link link-primary"
          to="/p/$projectId/saved"
          params={{ projectId }}
        >
          انتخاب دستی
        </Link>
      </div>
      {query.hasNextPage && (
        <button
          type="button"
          className="btn btn-sm btn-outline"
          disabled={query.isFetching}
          onClick={() => void query.fetchNextPage()}
        >
          {query.isFetchNextPageError
            ? "تلاش دوباره"
            : query.isFetching
              ? "در حال دریافت…"
              : "بررسی کلمات بیشتر"}{" "}
          ({number(query.data?.pages.flatMap((p) => p.rows).length ?? 0)} از{" "}
          {number(total)})
        </button>
      )}
      {proposals.length > 0 && (
        <p className="text-xs leading-6 text-base-content/70">
          هر شاخه تا ۵۰ عبارت هم‌موضوع دارد.{" "}
          {inventory.length && domain
            ? "تطابق با عنوان یا عبارت‌های سرچ کنسول، پیشنهادی است. پیش از ساخت صفحه آن را بازبینی کنید."
            : "برای یافتن صفحه‌های موجود، ابتدا از بخش کشف صفحات همین پروژه استفاده کنید."}
        </p>
      )}
      {proposals.map((branch) => (
        <Branch
          key={branch.pillar.id}
          branch={branch}
          canManage={canManage}
          onReview={() => setReview(branch)}
        />
      ))}
      {unassigned.length > 0 && (
        <details className="text-xs leading-6">
          <summary className="cursor-pointer">
            عبارت‌های بدون گروه · {number(unassigned.length)}
          </summary>
          <p>
            برای این عبارت‌ها موضوع مشترک کافی پیدا نشد یا ظرفیت شاخه پر بود.
            می‌توانید آن‌ها را دستی گروه‌بندی کنید.
          </p>
          <p className="break-words">
            {unassigned.map((t) => t.keyword).join("، ")}
          </p>
        </details>
      )}
      {review && (
        <KeywordPlanBuilder
          projectId={projectId}
          rows={review.terms}
          initialPillarId={review.pillar.id}
          onClose={() => setReview(null)}
          onCreated={(id) => {
            setReview(null);
            onCreated(id);
          }}
        />
      )}
    </div>
  );
}
function Branch({
  branch,
  canManage,
  onReview,
}: {
  branch: ArchitectureBranch;
  canManage: boolean;
  onReview: () => void;
}) {
  const { pillar, pages, terms } = branch;
  const country =
    getPersianCountryName(pillar.locationCode) ?? String(pillar.locationCode);
  const conflicts = pages.filter((page) => page.collision).length;
  return (
    <details className="rounded-lg bg-base-200/50 px-3 py-2">
      <summary className="cursor-pointer leading-7 break-words">
        <bdi className="font-semibold">{pillar.keyword}</bdi>
        <span className="text-xs text-base-content/75">
          {" "}
          · {country} ({pillar.languageCode}) · {number(terms.length)} عبارت ·{" "}
          {number(pages.length)} صفحه
        </span>
        {conflicts > 0 && (
          <span className="text-xs font-medium">
            {" "}
            · نیاز به بررسی هم‌پوشانی
          </span>
        )}
      </summary>
      <ol className="my-2 space-y-2">
        {pages.map((page, i) => (
          <li
            key={page.keyword}
            className={
              i
                ? "ms-2 border-s-2 border-primary/30 ps-3 py-1"
                : "rounded-lg bg-base-100 p-2"
            }
          >
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs text-primary">
                {i ? "پشتیبان" : "پیلار"} · {formats[page.format]}
              </span>
              <bdi className="font-medium break-words">{page.keyword}</bdi>
            </div>
            {page.secondary.length > 0 && (
              <div className="text-xs leading-6">
                در همین صفحه · {page.secondary.join("، ")}
              </div>
            )}
            <div className="text-xs leading-6">
              {!page.matches.length &&
                "تطابقی در صفحه‌های شناخته‌شده پیدا نشد."}
              {page.matches.map((hit) => (
                <div
                  key={hit.url}
                  className="flex gap-2 items-center flex-wrap"
                >
                  <span>{typeLabels[pageTypeOf(hit)]}</span>
                  <ExternalUrlCell
                    value={hit.url}
                    label={hit.title}
                    className="inline-flex max-w-full items-center gap-1 link link-primary"
                  />
                </div>
              ))}
              {page.alreadyMapped && (
                <p>این نشانی در نقشهٔ فعلی استفاده شده است.</p>
              )}
              {page.collision && (
                <p className="font-medium">
                  تطابق چندگانه · صفحهٔ هدف و امکان ادغام را بررسی کنید.
                </p>
              )}
            </div>
          </li>
        ))}
      </ol>
      {pages.length > 1 && (
        <p className="text-xs leading-6 mb-2">
          از «{pillar.keyword}» به صفحه‌های پشتیبان مرتبط و از هر پشتیبان در متن
          مناسب به پیلار لینک بدهید.
        </p>
      )}
      {canManage && (
        <button
          type="button"
          className="btn btn-sm btn-primary"
          onClick={onReview}
        >
          بازبینی و ساخت برنامه
        </button>
      )}
    </details>
  );
}

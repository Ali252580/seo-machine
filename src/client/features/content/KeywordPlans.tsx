import { PillarSearch } from "./PillarAdvisor";
import { KeywordArchitecture } from "./KeywordArchitecture";
import { Link } from "@tanstack/react-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import {
  getKeywordPlans,
  removeKeywordPlan,
} from "@/serverFunctions/keywordPlans";
import {
  type KeywordPlan,
  matchPlanPages,
  planBrief,
  planLinkTargets,
} from "@/shared/keywordPlan";
import { formats, goals } from "@/shared/keywordStrategy";
import {
  type DiscoveredClusterPage,
  type ContentCluster,
  clusterLinkUrlKey,
} from "@/shared/contentClusters";
import { pageTypeOf, typeLabels } from "@/shared/clusterPageType";
import { contentTopicSearch } from "./contentWorkspaceData";
import { ExternalUrlCell } from "@/client/components/table/url";

export function useKeywordPlans(projectId: string) {
  return useQuery({
    queryKey: ["keywordPlans", projectId],
    queryFn: () => getKeywordPlans({ data: { projectId } }),
    retry: false,
  });
}
type Props = {
  projectId: string;
  inventory: DiscoveredClusterPage[];
  domain: string;
  onMap?: (cluster: ContentCluster) => void;
  clusters: ContentCluster[];
};
export function KeywordPlans(props: Props) {
  const { projectId } = props;
  const query = useKeywordPlans(projectId);
  const [selected, setSelected] = useState("");
  const plans = query.data?.plans ?? [];
  const plan = plans.find((p) => p.id === selected) ?? plans[0];
  if (query.isError)
    return (
      <button
        className="btn btn-outline btn-sm"
        onClick={() => void query.refetch()}
      >
        دریافت دوبارهٔ برنامه‌های کلمات
      </button>
    );
  if (query.isPending) return <p role="status">دریافت برنامه‌های کلمات…</p>;
  return (
    <section className="rounded-2xl border border-base-300 bg-base-100 p-4 space-y-3">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <h2 className="font-bold">برنامهٔ محتوای کلمات ذخیره‌شده</h2>
        <Link
          to="/p/$projectId/saved"
          params={{ projectId }}
          className="btn btn-outline btn-sm"
        >
          انتخاب کلمات و ساخت برنامه
        </Link>
      </div>
      {!!props.domain && (
        <PillarSearch
          key={projectId + ":" + (plan?.id ?? "")}
          projectId={projectId}
          keyword={plan?.pages[0].keyword ?? ""}
          onEdit={props.onMap}
          disabled={!props.onMap}
        />
      )}
      <KeywordArchitecture
        key={projectId}
        {...props}
        plans={plans}
        canManage={!!query.data?.canManage}
        onCreated={setSelected}
      />
      {!plan ? (
        <p className="text-sm">
          از «معماری پیشنهادی سایت» شروع کنید یا کلمات را دستی انتخاب کنید.
        </p>
      ) : (
        <>
          {plans.length > 1 && (
            <select
              aria-label="انتخاب برنامه"
              value={plan.id}
              className="select max-w-full"
              onChange={(event) => setSelected(event.target.value)}
            >
              {plans.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.pages[0].keyword}
                </option>
              ))}
            </select>
          )}
          <PlanDetails
            key={plan.id}
            {...props}
            plan={plan}
            plans={plans}
            canManage={!!query.data?.canManage}
          />
        </>
      )}
    </section>
  );
}
function PlanDetails({
  projectId,
  domain,
  inventory,
  plan,
  plans,
  canManage,
  onMap,
  clusters,
}: Props & { plan: KeywordPlan; plans: KeywordPlan[]; canManage: boolean }) {
  const client = useQueryClient();
  const [confirm, setConfirm] = useState(false);
  const remove = useMutation({
    mutationFn: () =>
      removeKeywordPlan({
        data: { projectId, id: plan.id, createdAt: plan.createdAt },
      }),
    onSuccess: async (result) => {
      await client.invalidateQueries({ queryKey: ["keywordPlans", projectId] });
      if (!result.removed)
        toast.error("برنامه تغییر کرده است. فهرست را دوباره بررسی کنید.");
    },
    onError: () => toast.error("حذف برنامه انجام نشد."),
  });
  const otherPages = plans
    .filter(
      (item) =>
        item.id !== plan.id &&
        item.locationCode === plan.locationCode &&
        item.languageCode === plan.languageCode,
    )
    .flatMap((item) => item.pages);
  const matches = matchPlanPages(
    [...plan.pages, ...otherPages],
    inventory,
    domain,
  );
  const targets = planLinkTargets(matches).slice(0, plan.pages.length);
  const primary = targets[0];
  const mapped = targets
    .slice(1)
    .filter((page): page is DiscoveredClusterPage => !!page);
  const unique = new Set(mapped.map((p) => clusterLinkUrlKey(p.url)));
  const canMap =
    primary &&
    onMap &&
    mapped.length <= 20 &&
    unique.size === mapped.length &&
    !unique.has(clusterLinkUrlKey(primary.url)) &&
    !clusters.some(
      (c) => clusterLinkUrlKey(c.pillar.url) === clusterLinkUrlKey(primary.url),
    );
  return (
    <>
      <Link
        className="btn btn-sm btn-primary"
        to="/p/$projectId/recommendations"
        params={{ projectId }}
        hash={"plan-" + plan.id}
      >
        {plan.execution
          ? "مشاهدهٔ روند اجرا"
          : "بررسی و تأیید در خودکارسازی سئو"}
      </Link>
      <p className="text-sm text-base-content/70">
        {goals[plan.goal]} · {(plan.pages.length - 1).toLocaleString("fa-IR")}{" "}
        صفحهٔ پشتیبان ·{" "}
        {new Date(plan.createdAt).toLocaleDateString("fa-IR", {
          timeZone: "Asia/Tehran",
        })}
      </p>
      <p className="text-xs leading-6 text-base-content/70">
        {inventory.length
          ? "قبل از نگارش، تطابق‌های احتمالی با عنوان و عبارت‌های ثبت‌شدهٔ همین سایت را بررسی کنید."
          : "هنوز صفحه‌ای برای مقایسه در دسترس نیست. از بخش کشف صفحات همین نقشه، نشانی‌های سایت را دریافت کنید."}{" "}
        پس از انتشار، نشانی تازه را در نقشه ثبت کنید.
      </p>
      <ol className="space-y-2">
        {plan.pages.map((entry, i) => {
          const hits = matches[i];
          const destinations = i
            ? primary
              ? [primary]
              : []
            : targets.slice(1).filter((p): p is DiscoveredClusterPage => !!p);
          const brief = planBrief(
            entry,
            plan,
            primary?.url,
            destinations.map((page) => page.url),
          );
          const writePage = ["product", "service", "gallery"].includes(
            entry.format,
          );
          const collision = hits.length === 1 && !targets[i];
          return (
            <li
              key={entry.keyword}
              className={
                i
                  ? "ms-2 border-s-2 border-primary/30 ps-3 py-2"
                  : "rounded-xl bg-primary/5 p-3"
              }
            >
              <div className="flex flex-wrap gap-2 items-center justify-between">
                <div className="min-w-0">
                  <span className="text-xs text-primary">
                    {i ? "کلاستر" : "پیلار"} · {formats[entry.format]}
                  </span>
                  <h3 className="font-semibold break-words">{entry.keyword}</h3>
                  {entry.secondary.length > 0 && (
                    <p className="text-sm leading-7">
                      در همین صفحه پوشش دهید · {entry.secondary.join("، ")}
                    </p>
                  )}
                </div>
                {!plan.execution && !hits.length && (
                  <Link
                    className="btn btn-primary btn-sm"
                    to="/p/$projectId/content"
                    params={{ projectId }}
                    search={{
                      ...contentTopicSearch(entry.keyword),
                      mode: writePage ? "page" : "article",
                      brief,
                    }}
                  >
                    شروع پیش‌نویس
                  </Link>
                )}
              </div>
              {collision && (
                <p className="text-sm text-warning-content bg-warning/40 rounded-lg p-2">
                  یک نشانی با چند موضوع تطابق دارد. پیش از نوشتن، ادغام آن‌ها را
                  بررسی کنید.
                </p>
              )}
              {hits.length > 1 && (
                <p className="text-sm">
                  چند صفحهٔ احتمالی پیدا شد. صفحهٔ هدف را انتخاب کنید.
                </p>
              )}
              {hits.map((hit) => (
                <div
                  key={hit.url}
                  className="flex min-w-0 flex-wrap gap-2 items-center text-sm mt-2"
                >
                  <span className="text-xs">{typeLabels[pageTypeOf(hit)]}</span>
                  <ExternalUrlCell
                    value={hit.url}
                    label={hit.title}
                    className="inline-flex max-w-full items-center gap-1 link link-primary"
                  />
                  {!plan.execution && (
                    <Link
                      className="btn btn-sm btn-outline"
                      to="/p/$projectId/content"
                      params={{ projectId }}
                      search={{
                        ...contentTopicSearch(entry.keyword, hit.url),
                        title: hit.title.slice(0, 180),
                        brief,
                      }}
                    >
                      بهبود صفحهٔ موجود
                    </Link>
                  )}
                </div>
              ))}
              <details className="mt-1 text-xs leading-6">
                <summary className="cursor-pointer">
                  راهنمای نگارش و لینک داخلی
                </summary>
                <p className="break-words">{brief}</p>
                {destinations.length > 0 && (
                  <ul className="mt-1 space-y-1">
                    {destinations.map((page) => (
                      <li key={page.url}>
                        مقصد پیشنهادی ·{" "}
                        <ExternalUrlCell
                          value={page.url}
                          label={page.title}
                          className="inline-flex max-w-full items-center gap-1 link link-primary"
                        />
                      </li>
                    ))}
                  </ul>
                )}
              </details>
            </li>
          );
        })}
      </ol>
      <div className="flex flex-wrap gap-2">
        {canMap && primary && onMap && (
          <button
            type="button"
            className="btn btn-sm btn-outline"
            onClick={() => onMap({ pillar: primary, pages: mapped })}
          >
            بازبینی پیلار و {mapped.length.toLocaleString("fa-IR")} صفحهٔ موجود
            در نقشه
          </button>
        )}
        {canManage &&
          (!plan.execution ||
            plan.execution.history.length === plan.pages.length) &&
          (!confirm ? (
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => setConfirm(true)}
            >
              حذف برنامه
            </button>
          ) : (
            <>
              <p className="text-sm">
                این برنامه حذف شود؟ کلمات ذخیره‌شده، نقشهٔ صفحات و پیش‌نویس‌ها
                محفوظ می‌مانند.
              </p>
              <button
                type="button"
                className="btn btn-sm btn-error"
                disabled={remove.isPending}
                onClick={() => remove.mutate()}
              >
                حذف برنامه
              </button>
              <button
                type="button"
                className="btn btn-sm"
                disabled={remove.isPending}
                onClick={() => setConfirm(false)}
              >
                انصراف
              </button>
            </>
          ))}
      </div>
    </>
  );
}

import { LoadingStatus } from "@/client/components/LoadingStatus";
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
import type { KeywordPlan } from "@/shared/keywordPlan";
import { goals, formats } from "@/shared/keywordStrategy";
import type {
  ContentCluster,
  DiscoveredClusterPage,
} from "@/shared/contentClusters";
import {
  executionError,
  executionRef,
  useKeywordExecution,
} from "./useKeywordExecution";
import { phraseKey } from "@/shared/iranKeywordResearch";

export function useKeywordPlans(projectId: string) {
  return useQuery({
    queryKey: ["keywordPlans", projectId],
    queryFn: () => getKeywordPlans({ data: { projectId } }),
    retry: false,
  });
}
type Props = {
  compact?: boolean;
  onUsePlan?: (topic: string, terms: string[]) => void;
  projectId: string;
  inventory: DiscoveredClusterPage[];
  domain: string;
  onMap?: (cluster: ContentCluster, inspected: DiscoveredClusterPage[]) => void;
  clusters: ContentCluster[];
};
export function KeywordPlans(props: Props) {
  const { projectId } = props;
  const query = useKeywordPlans(projectId);
  const [selected, setSelected] = useState("");
  const plans = query.data?.plans ?? [];
  const plan =
    selected === ":lookup"
      ? undefined
      : (plans.find((p) => p.id === selected) ?? plans[0]);
  if (query.isError)
    return (
      <>
        {!props.compact && props.domain && (
          <PillarSearch
            projectId={projectId}
            keyword=""
            onEdit={props.onMap}
            disabled={!props.onMap}
          />
        )}
        <button
          className="btn btn-outline btn-sm"
          onClick={() => void query.refetch()}
        >
          دریافت دوبارهٔ برنامه‌های کلمات
        </button>
      </>
    );
  if (query.isPending)
    return <LoadingStatus>دریافت برنامه‌های کلمات…</LoadingStatus>;
  return (
    <section className="rounded-2xl border border-base-300 bg-base-100 p-4 space-y-3">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <h2 className="font-bold">موضوع‌ها و صفحات</h2>
        <Link
          to="/p/$projectId/saved"
          params={{ projectId }}
          className="btn btn-outline btn-sm"
        >
          انتخاب کلمات و ساخت برنامه
        </Link>
      </div>
      <KeywordArchitecture
        key={projectId}
        {...props}
        plans={plans}
        canManage={!!query.data?.canManage}
        onCreated={setSelected}
      />
      {plans.length > 0 && (
        <label className="flex items-center gap-2 flex-wrap text-sm">
          موضوع اصلی
          <select
            aria-label="انتخاب برنامه"
            className="select select-sm max-w-full"
            value={plan?.id ?? ":lookup"}
            onChange={(event) => setSelected(event.target.value)}
          >
            {plans.map((p) => (
              <option key={p.id} value={p.id}>
                {p.pages[0].keyword}
              </option>
            ))}
            <option value=":lookup">پیشنهاد خودکار از کل سایت</option>
          </select>
        </label>
      )}
      {!props.compact && !!props.domain && (
        <PillarSearch
          key={projectId + ":" + (plan?.id ?? "")}
          projectId={projectId}
          keyword={plan?.pages[0].keyword ?? ""}
          onEdit={props.onMap}
          disabled={!props.onMap}
        />
      )}
      {plan && props.onUsePlan && (
        <button
          type="button"
          className="btn btn-primary btn-sm"
          onClick={() =>
            props.onUsePlan?.(
              plan.pages[0].keyword,
              plan.pages.slice(1).map((p) => p.keyword),
            )
          }
        >
          استفاده از موضوع و زیرموضوع‌های برنامه
        </button>
      )}
      {plan && (
        <PlanDetails
          key={plan.id}
          projectId={projectId}
          plan={plan}
          clusters={props.clusters}
          canManage={!!query.data?.canManage && !!props.domain}
        />
      )}
    </section>
  );
}
function PlanDetails({
  projectId,
  plan,
  clusters,
  canManage,
}: Pick<Props, "projectId" | "clusters"> & {
  plan: KeywordPlan;
  canManage: boolean;
}) {
  const client = useQueryClient();
  const advance = useKeywordExecution(projectId, executionRef(plan));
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
  const [pillar, ...children] = plan.pages;
  const bound = clusters.find((group) =>
    group.pillar.pillarTopics?.some(
      (term) => phraseKey(term) === phraseKey(pillar.keyword),
    ),
  );
  return (
    <>
      <div className="space-y-2">
        <h3 className="font-semibold text-sm">
          زیرموضوع‌های «{pillar.keyword}» ·{" "}
          {children.length.toLocaleString("fa-IR")}
        </h3>
        {pillar.secondary.length > 0 && (
          <p className="text-xs">
            عبارت‌های مکمل پیلار · {pillar.secondary.join("، ")}
          </p>
        )}
        {children.length > 0 && (
          <ul className="divide-y divide-base-300 rounded-lg border border-base-300 px-3">
            {children.map((entry) => (
              <li key={entry.keyword} className="py-2 text-sm">
                <div className="flex flex-wrap justify-between gap-2">
                  <bdi>{entry.keyword}</bdi>
                  <span className="text-xs text-base-content/65">
                    {formats[entry.format]}
                  </span>
                </div>
                {entry.secondary.length > 0 && (
                  <p className="text-xs mt-1 text-base-content/70">
                    {entry.secondary.join("، ")}
                  </p>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
      <div className="flex flex-wrap gap-2 items-center">
        <span className="text-xs text-base-content/70">{goals[plan.goal]}</span>
        {plan.execution ? (
          <Link
            className="btn btn-sm btn-outline"
            to="/p/$projectId/recommendations"
            params={{ projectId }}
            hash={"plan-" + plan.id}
          >
            مشاهدهٔ صف در خودکارسازی
          </Link>
        ) : (
          canManage && (
            <button
              type="button"
              className="btn btn-primary btn-sm"
              disabled={advance.isPending}
              onClick={() => {
                if (
                  !bound &&
                  !window.confirm(
                    "صفحه‌ای تأیید نشده است. برنامه بدون نشانی به صف اضافه شود؟",
                  )
                )
                  return;
                advance.mutate(
                  { type: "start" },
                  {
                    onSuccess: () =>
                      toast.success(
                        "برنامه به صف خودکارسازی منتقل شد. نگارش به تأیید جداگانه نیاز دارد.",
                      ),
                  },
                );
              }}
            >
              {advance.isPending ? (
                <LoadingStatus>در حال افزودن به صف…</LoadingStatus>
              ) : (
                "تأیید برنامه و افزودن به صف خودکارسازی"
              )}
            </button>
          )
        )}
        {advance.isError && <p role="alert">{executionError(advance.error)}</p>}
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
                {remove.isPending ? (
                  <LoadingStatus>در حال حذف برنامه…</LoadingStatus>
                ) : (
                  "حذف برنامه"
                )}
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

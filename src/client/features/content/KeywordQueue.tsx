import {
  panel,
  ReportHeading,
  ReportEmpty,
  SummaryNumbers,
  disclosure,
} from "../projects/AutomationUI";
import { useState } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { getContentClusters } from "@/serverFunctions/contentClusters";
import { useKeywordPlans } from "./KeywordPlans";
import {
  mergeDiscoveredPages,
  type DiscoveredClusterPage,
} from "@/shared/contentClusters";
import type { KeywordPlan } from "@/shared/keywordPlan";
import { queueInventory } from "@/shared/clusterEvidence";
import { executionReview } from "@/shared/keywordExecution";
import { goals, formats } from "@/shared/keywordStrategy";
import { ExternalUrlCell } from "@/client/components/table/url";
import {
  executionRef,
  reviewRequest,
  useKeywordExecution,
  executionError,
} from "./useKeywordExecution";
import { contentTopicSearch } from "./contentWorkspaceData";

const count = (n: number) => n.toLocaleString("fa-IR");
export function KeywordQueue({ projectId }: { projectId: string }) {
  const query = useKeywordPlans(projectId);
  const plans = query.data?.plans ?? [];
  const queued = plans.filter((plan) => !!plan.execution);
  const site = useQuery({
    queryKey: ["contentClusters", projectId],
    queryFn: () => getContentClusters({ data: { projectId } }),
    enabled: !!queued.length,
    retry: false,
  });
  const inventory = queueInventory(
    mergeDiscoveredPages([
      ...(site.data?.pages ?? []),
      ...(site.data?.clusters ?? []).flatMap((c) => [c.pillar, ...c.pages]),
    ]),
  );
  const domain = site.data?.domain ?? "";
  return (
    <section id="architecture-queue" className={panel}>
      <ReportHeading
        title="صف اجرای برنامه‌های تأییدشده"
        detail={
          query.data && queued.length > 0
            ? count(queued.length) + " برنامه"
            : undefined
        }
      >
        <Link
          to="/p/$projectId/clusters"
          params={{ projectId }}
          className="btn btn-sm btn-soft btn-primary min-h-11 w-full sm:w-auto"
        >
          مدیریت نقشه
        </Link>
      </ReportHeading>
      {query.isError || site.isError ? (
        <button
          className="btn btn-sm"
          onClick={() => void (query.isError ? query : site).refetch()}
        >
          دریافت دوبارهٔ برنامه‌ها
        </button>
      ) : query.isPending || (queued.length && site.isPending) ? (
        <p role="status">بررسی برنامه‌ها…</p>
      ) : !queued.length ? (
        <ReportEmpty>
          <p className="font-bold">صف محتوا خالی است</p>برنامه‌ای برای اجرا
          تأیید نشده است. از «مدیریت نقشه» برنامهٔ محتوا را بررسی کنید.
        </ReportEmpty>
      ) : !domain ? (
        <p>دامنهٔ پروژه را در تنظیمات ثبت کنید.</p>
      ) : (
        <>
          <p className="text-sm leading-7 text-base-content/75">
            ابتدا پیلار و سپس هر صفحه با تأیید شما بررسی می‌شود. نگارش و ارسال
            به وردپرس تأیید جدا می‌خواهند.
          </p>
          {queued.map((plan) => (
            <PlanQueue
              key={plan.id + plan.createdAt}
              {...{ plan, plans, domain, inventory, projectId }}
              canManage={!!query.data?.canManage}
            />
          ))}
        </>
      )}
    </section>
  );
}

type Props = {
  plan: KeywordPlan;
  plans: KeywordPlan[];
  domain: string;
  inventory: DiscoveredClusterPage[];
  projectId: string;
  canManage: boolean;
};
function PlanQueue({
  plan,
  plans,
  inventory,
  domain,
  projectId,
  canManage,
}: Props) {
  const run = plan.execution;
  const ref = executionRef(plan);
  const advance = useKeywordExecution(projectId, ref);
  const index = run?.history.length ?? 0;
  const entry = plan.pages[index];

  const accepted =
    run?.history.filter((h) => h.status === "accepted").length ?? 0;
  return (
    <article
      id={"plan-" + plan.id}
      className="rounded-xl border border-base-300 bg-base-100 p-3 space-y-2 scroll-mt-5 text-sm"
    >
      <div className="flex flex-wrap justify-between gap-2">
        <h3 className="font-bold break-words">{plan.pages[0].keyword}</h3>
        <span className="badge badge-soft badge-primary">
          {goals[plan.goal]}
        </span>
      </div>
      <SummaryNumbers
        items={[
          ["تأیید شده", count(accepted)],
          ["رد شده", count(index - accepted)],
          ["باقی‌مانده", count(plan.pages.length - index)],
        ]}
      />
      <progress
        aria-label="تعداد صفحات تعیین تکلیف شده"
        className="progress progress-primary w-full"
        value={index}
        max={plan.pages.length}
      />
      <details className={disclosure}>
        <summary>ترتیب صفحه‌ها و وضعیت اجرا</summary>
        <ol className="space-y-1 py-2">
          {plan.pages.map((page, i) => {
            const previous = run?.history[i];
            return (
              <li
                key={page.keyword}
                className="text-sm leading-7 border-b border-base-300 py-1 last:border-none"
              >
                {count(i + 1)}. {page.keyword} ·{" "}
                {previous
                  ? previous.status === "accepted"
                    ? "پیش‌نویس تأیید شده · " +
                      count(previous.words ?? 0) +
                      " کلمه"
                    : "رد شده"
                  : i === index
                    ? run?.active
                      ? "در حال نگارش"
                      : "منتظر تأیید"
                    : "در صف"}
              </li>
            );
          })}
        </ol>
      </details>
      {advance.isError && (
        <p role="alert" className="text-error">
          {executionError(advance.error)}
        </p>
      )}
      {!entry ? (
        <p className="text-success">
          بازبینی صف تمام شد. هیچ صفحه‌ای از این صف منتشر نشد.
        </p>
      ) : !canManage ? (
        <p>تأیید مرحله‌ها با مدیر پروژه است.</p>
      ) : !run || run.domain !== domain ? (
        <p role="alert">
          دامنهٔ این برنامه با پروژه متفاوت است. اجرا متوقف شد.
        </p>
      ) : (
        <QueueStep
          key={run.revision}
          {...{ projectId, plan, plans, inventory, domain, advance }}
        />
      )}
    </article>
  );
}

function QueueStep({
  projectId,
  plan,
  plans,
  inventory,
  domain,
  advance,
}: Omit<Props, "canManage"> & {
  advance: ReturnType<typeof useKeywordExecution>;
}) {
  const navigate = useNavigate();
  const client = useQueryClient();
  const { index, choices, hasHits, ambiguous } = executionReview(
    plan,
    plans,
    inventory,
    domain,
  );
  const page = plan.pages[index];
  const [choice, setChoice] = useState("");
  const selected = ambiguous ? choice : choices[0]?.url;
  const active = plan.execution?.active;
  function openEditor(updated: KeywordPlan, begin = false) {
    const task = updated.execution?.active;
    if (!task) return;
    const ref = executionRef(updated);
    if (begin)
      client.setQueryData(reviewRequest(projectId, ref), {
        keyword: page.keyword,
        target: task.target,
        title: task.title,
        at: Date.now(),
      });
    void navigate({
      to: "/p/$projectId/content",
      params: { projectId },
      search: {
        ...contentTopicSearch(page.keyword, task.target),
        mode: task.mode,
        title: task.title,
        brief: task.brief,
        workflow: ref.id,
        revision: ref.revision,
        planDate: ref.createdAt,
      },
    });
  }
  return (
    <div className="space-y-2 rounded-lg bg-base-200/50 p-3">
      <p className="font-semibold">
        {index ? "پشتیبان" : "پیلار"} · {page.keyword} · {formats[page.format]}
      </p>
      {page.secondary.length > 0 && (
        <p>عبارت‌های مکمل · {page.secondary.join("، ")}</p>
      )}
      {active ? (
        <>
          <p className="text-xs leading-6 break-words">{active.brief}</p>
          <div className="flex gap-2 flex-wrap">
            <button
              type="button"
              className="btn btn-sm btn-primary"
              disabled={advance.isPending}
              onClick={() => openEditor(plan)}
            >
              ادامه در ویرایشگر
            </button>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              disabled={advance.isPending}
              onClick={() => advance.mutate({ type: "back" })}
            >
              بازگشت به انتخاب هدف
            </button>
          </div>
        </>
      ) : (
        <>
          {ambiguous && (
            <p className="text-sm">
              چند موضوع یا صفحه هم‌پوشانی دارند. صفحه‌ای انتخاب کنید یا موضوع را
              رد کنید.
            </p>
          )}
          {choices.map((hit) => (
            <div key={hit.url} className="flex items-center gap-2 flex-wrap">
              {ambiguous && (
                <input
                  type="radio"
                  name={"target-" + plan.id}
                  className="radio radio-sm"
                  checked={choice === hit.url}
                  aria-label={"انتخاب " + hit.title}
                  onChange={() => setChoice(hit.url)}
                />
              )}
              <span>بهبود</span>
              <ExternalUrlCell
                value={hit.url}
                label={hit.title}
                className="link link-primary inline-flex max-w-full items-center gap-1"
              />
            </div>
          ))}
          {!hasHits && (
            <p>
              بررسی برای پیش‌نویس جدید ·{" "}
              {inventory.length
                ? "تطابق قطعی در فهرست ثبت‌شده پیدا نشد."
                : "صفحه‌ای برای مقایسه ثبت نشده است."}{" "}
              پوشش موضوع در ویرایشگر بررسی می‌شود.
            </p>
          )}
          {hasHits && !choices.length && (
            <p>
              این نشانی در مرحلهٔ قبلی تأیید شده است. موضوع تکراری را رد کنید.
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className="btn btn-primary btn-sm h-auto py-2"
              disabled={
                advance.isPending ||
                (hasHits && !choices.some((c) => c.url === selected))
              }
              onClick={() =>
                advance.mutate(
                  { type: "prepare", target: selected },
                  { onSuccess: (updated) => openEditor(updated, true) },
                )
              }
            >
              تأیید هدف و بررسی موضوع
            </button>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              disabled={advance.isPending}
              onClick={() => {
                if (
                  window.confirm(
                    "این موضوع از صف فعلی رد شود؟ کلمه و پیش‌نویس حفظ می‌شوند.",
                  )
                )
                  advance.mutate({ type: "skip" });
              }}
            >
              رد این موضوع
            </button>
          </div>
        </>
      )}
    </div>
  );
}

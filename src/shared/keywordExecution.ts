import { z } from "zod";
import {
  ARTICLE_MIN_SECTIONS,
  ARTICLE_MIN_WORDS,
  inspectArticleDraft,
} from "./articleDraft";
import {
  clusterLinkUrlKey,
  normalizeTopicText,
  isEditorialPage,
  sameSitePage,
  type DiscoveredClusterPage,
} from "./contentClusters";
import {
  matchPlanPages,
  planLinkTargets,
  planBrief,
  type KeywordPlan,
} from "./keywordPlan";

const target = z.string().url().max(1000).optional();
export const executionAction = z.discriminatedUnion("type", [
  z.object({ type: z.literal("start") }),
  z.object({ type: z.literal("prepare"), target }),
  z.object({ type: z.literal("back") }),
  z.object({ type: z.literal("skip") }),
  z.object({
    type: z.literal("approve"),
    keyword: z.string().min(1).max(100),
    title: z.string().trim().min(5).max(180),
    content: z.string().max(250000),
    target,
  }),
]);
export type ExecutionAction = z.infer<typeof executionAction>;
type Execution = NonNullable<KeywordPlan["execution"]>;

export function executionReview(
  plan: KeywordPlan,
  plans: KeywordPlan[],
  inventory: DiscoveredClusterPage[],
  domain: string,
) {
  const other = plans.filter(
    (item) =>
      item.id !== plan.id &&
      item.locationCode === plan.locationCode &&
      item.languageCode === plan.languageCode,
  );
  const matches = matchPlanPages(
    [...plan.pages, ...other.flatMap((item) => item.pages)],
    inventory,
    domain,
  );
  const targets = planLinkTargets(matches).slice(0, plan.pages.length);
  const index = plan.execution?.history.length ?? 0;
  const completed = new Set(
    plan.execution?.history.flatMap((step) =>
      step.target ? [clusterLinkUrlKey(step.target)] : [],
    ) ?? [],
  );
  const choices = (matches[index] ?? []).filter(
    (page) => !completed.has(clusterLinkUrlKey(page.url)),
  );
  return {
    index,
    choices,
    targets,
    hasHits: !!matches[index]?.length,
    ambiguous: !!matches[index]?.length && !targets[index],
  };
}
type Context = {
  plan: KeywordPlan;
  plans: KeywordPlan[];
  domain: string;
  inventory: DiscoveredClusterPage[];
  now: string;
};
export function transitionExecution(
  context: Context,
  action: ExecutionAction,
): Execution | null {
  const { plan, domain, now } = context;
  const run = plan.execution;
  if (!domain || (run && run.domain !== domain)) return null;
  if (action.type === "start")
    return run ? null : { domain, revision: 1, startedAt: now, history: [] };
  if (!run || run.history.length >= plan.pages.length) return null;
  const next = { ...run, revision: run.revision + 1 };
  const current = plan.pages[run.history.length];
  if (action.type === "back")
    return run.active ? { ...next, active: undefined } : null;
  if (action.type === "skip")
    return run.active
      ? null
      : { ...next, history: [...run.history, { status: "skipped", at: now }] };
  if (action.type === "approve") {
    if (
      !run.active ||
      run.active.target !== action.target ||
      normalizeTopicText(action.keyword) !== normalizeTopicText(current.keyword)
    )
      return null;
    const draft = inspectArticleDraft(action.content);
    if (
      !draft.supportedHtml ||
      draft.wordCount < ARTICLE_MIN_WORDS ||
      draft.distinctSections < ARTICLE_MIN_SECTIONS
    )
      return null;
    return {
      ...next,
      active: undefined,
      history: [
        ...run.history,
        {
          status: "accepted",
          at: now,
          target: action.target,
          words: draft.wordCount,
          title: action.title,
        },
      ],
    };
  }
  if (run.active) return null;
  const { targets, choices, hasHits, index } = executionReview(
    plan,
    context.plans,
    context.inventory,
    domain,
  );
  const selected = choices.find((page) => page.url === action.target);
  if (hasHits ? !selected : action.target !== undefined) return null;
  if (
    action.target &&
    (!sameSitePage(action.target, domain) || !isEditorialPage(action.target))
  )
    return null;
  const parent = run.history[0]?.target;
  const children = index
    ? []
    : targets.slice(1).flatMap((page) => (page ? [page.url] : []));
  const mode =
    selected || ["product", "service", "gallery"].includes(current.format)
      ? "page"
      : "article";
  return {
    ...next,
    active: {
      target: selected?.url,
      title: selected?.title ?? current.keyword,
      mode,
      brief: planBrief(current, plan, parent, children),
    },
  };
}

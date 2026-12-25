import {
  clusterLinkUrlKey,
  normalizeTopicText,
  type ContentCluster,
} from "@/shared/contentClusters";
import { prepareBlueprint } from "@/serverFunctions/clusterBlueprint";
import { identity, type Page } from "@/shared/clusterBlueprint";
type Advice = NonNullable<Awaited<ReturnType<typeof prepareBlueprint>>>;
type Choice = Advice["choices"][number];
export function describePick(
  pillar: Page | undefined,
  pick: Choice | undefined,
  keyword: string,
) {
  if (!pillar) return "هنوز صفحهٔ مناسبی برای پیلار پیدا نشده است.";
  const name = "«" + pillar.title.split(/[|»｜]/)[0].trim() + "»";
  if (!pick || identity(pillar) !== identity(pick.page) || pick.approved)
    return name + " قبلاً برای این گروه تأیید شده است.";
  if (pick.primary)
    return (
      name +
      " موضوع «" +
      keyword +
      "» را در عنوان اصلی و متن صفحه پوشش می‌دهد." +
      (pick.metric
        ? " در سرچ کنسول برای همین عبارت " +
          pick.metric.clicks.toLocaleString("fa") +
          " کلیک و " +
          pick.metric.impressions.toLocaleString("fa") +
          " نمایش دارد."
        : "")
    );
  if (pick.metric)
    return (
      name +
      " برای جست‌وجوی «" +
      keyword +
      "» در سرچ کنسول " +
      pick.metric.impressions.toLocaleString("fa") +
      " نمایش و " +
      pick.metric.clicks.toLocaleString("fa") +
      " کلیک داشته است."
    );
  if (pick.fit === 3)
    return "موضوع «" + keyword + "» در متن اصلی " + name + " بررسی شده است.";
  return "پیلار پیشنهادی برای «" + keyword + "» صفحهٔ " + name + " است.";
}
export function signals(choice?: Choice) {
  return JSON.stringify({
    approved: choice?.approved,
    fit: choice?.fit,
    exact: choice?.metric,
    search: choice?.insight?.topic,
    phrases: choice?.insight?.phrases.map((p) => p.term),
  }).slice(0, 600);
}

function candidates(advice: Advice, groups: ContentCluster[]) {
  const taken = new Set(groups.flatMap((g) => g.pages.map(identity)));
  const choices = advice.choices.filter(
    (c) => c.primary || (c.approved && !taken.has(identity(c.page))),
  );
  const list: Page[] = [];
  const add = (p: Page) => {
    if (!list.some((q) => identity(p) === identity(q))) list.push(p);
  };
  choices.forEach((c) => add(c.page));
  groups
    .filter(
      (g) =>
        choices.some((c) => identity(c.page) === identity(g.pillar)) ||
        g.pillar.pillarTopics?.some(
          (t) => normalizeTopicText(t) === normalizeTopicText(advice.keyword),
        ),
    )
    .forEach((g) => {
      add(g.pillar);
      g.pages.forEach(add);
    });
  choices.forEach((c) => c.members.forEach((m) => add(m.page)));
  advice.inspected
    .filter(
      (p) =>
        p.bodyKind === "text" &&
        !taken.has(identity(p)) &&
        (!p.canonicalUrl || clusterLinkUrlKey(p.canonicalUrl) === identity(p)),
    )
    .forEach(add);
  return { choices, list: list.slice(0, 40) };
}

export async function researchCandidates(
  projectId: string,
  requested: string,
  plans: string[],
  groups: ContentCluster[],
  stage: (s: string) => void,
) {
  const prepare = (keyword: string) =>
    prepareBlueprint({ data: { projectId, keyword, plans } });
  const first = await prepare(requested);
  if (!first?.domain || first.keyword.length < 2)
    throw new Error("موضوع اصلی پیدا نشد. یک عبارت وارد کنید.");
  const initial = candidates(first, groups);
  // Only probe alternative topics before the web studies and final decision.
  if (!requested && !initial.choices.length) {
    for (const topic of (first.topics ?? [])
      .filter((t) => t !== first.keyword && t.length >= 2 && t.length <= 100)
      .slice(0, 2)) {
      stage("بررسی موضوع بعدی برای یافتن پیلار معتبر · " + topic);
      const next = await prepare(topic).catch(() => null);
      if (!next?.domain) continue;
      const found = candidates(next, groups);
      if (found.choices.length) return { a: next, ...found };
    }
  }
  return { a: first, ...initial };
}

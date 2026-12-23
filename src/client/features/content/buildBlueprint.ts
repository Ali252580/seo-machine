import type { QueryClient } from "@tanstack/react-query";
import { relevantSupport } from "@/shared/clusterEvidence";
import { pageMatcher } from "@/shared/pageMatcher";
import { sort } from "remeda";
import {
  prepareBlueprint,
  decideBlueprint,
} from "@/serverFunctions/clusterBlueprint";
import { getKeywordPlans } from "@/serverFunctions/keywordPlans";
import { pillarStudyKey, searchSources, studySources } from "./researchQueries";
import {
  researchDestinations,
  distinctReferences,
  researchDigest,
} from "@/shared/researchDigest";
import {
  identity,
  intentLabel,
  uncovered,
  type Page,
} from "@/shared/clusterBlueprint";
import {
  normalizeTopicText,
  clusterLinkUrlKey,
  sameTopicTitle,
  type ContentCluster,
} from "@/shared/contentClusters";
import { topicCore } from "@/shared/keywordStrategy";

type Advice = NonNullable<Awaited<ReturnType<typeof prepareBlueprint>>>;
type Choice = Advice["choices"][number];
function related(keyword: string, terms: string[]) {
  const words = topicCore(normalizeTopicText(keyword))
    .split(" ")
    .filter((t) => t.length >= 2);
  return [...new Set(terms)].filter(
    (t) =>
      t.length >= 2 &&
      t.length <= 100 &&
      words.some((w) => normalizeTopicText(t).split(" ").includes(w)),
  );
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
function describePick(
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
function signals(choice?: Choice) {
  return JSON.stringify({
    approved: choice?.approved,
    fit: choice?.fit,
    exact: choice?.metric,
    search: choice?.insight?.topic,
    phrases: choice?.insight?.phrases.map((p) => p.term),
  }).slice(0, 600);
}
async function readStudies(
  client: QueryClient,
  projectId: string,
  a: Advice,
  issues: string[],
) {
  const { keyword, domain } = a;
  const study = async (projectOnly: boolean) => {
    try {
      const search = await searchSources(
        client,
        projectId,
        keyword,
        projectOnly,
      );
      if (!search.items.length) return null;
      const reading = await studySources(
        client,
        projectId,
        keyword,
        search.items,
      );
      return { search, reading };
    } catch {
      return null;
    }
  };
  const [web, rivals] = await Promise.all([study(false), study(true)]);
  if (!web?.reading.references.length)
    issues.push("از جست‌وجوی وب منبع قابل خواندن دریافت نشد.");
  if (!rivals?.reading.references.length)
    issues.push("از رقبای ثبت‌شده منبع قابل خواندن دریافت نشد.");
  const references = distinctReferences([
    ...(web?.reading.references ?? []),
    ...(rivals?.reading.references ?? []),
  ]);
  const topics = researchDigest(keyword, references);
  const terms = [
    ...new Set(
      [
        ...topics,
        ...(web?.reading.topics ?? []),
        ...(rivals?.reading.topics ?? []),
      ].map((t) => t.term),
    ),
  ];
  const matches = researchDestinations(domain, keyword, a.inspected, topics);
  const reusable = web?.reading.references.length ? web : rivals;
  if (reusable)
    client.setQueryData(pillarStudyKey(projectId, keyword), reusable);
  return { references, terms, matches };
}
export async function buildBlueprint(
  client: QueryClient,
  projectId: string,
  requested: string,
  { groups, inventory }: { groups: ContentCluster[]; inventory: Page[] },
  stage: (s: string) => void,
) {
  stage("بررسی برنامه‌ها، صفحات سایت و داده‌های سرچ کنسول…");
  const plans = await getKeywordPlans({ data: { projectId } }).catch(
    () => null,
  );
  const planTerms =
    plans?.plans.flatMap((plan) =>
      plan.pages.flatMap((p) => [p.keyword, ...p.secondary]),
    ) ?? [];
  const a = await prepareBlueprint({
    data: {
      projectId,
      keyword: requested,
      plans: planTerms.filter((t) => t.length <= 100).slice(0, 100),
    },
  });
  if (!a?.domain || a.keyword.length < 2)
    throw new Error("موضوع اصلی پیدا نشد. یک عبارت وارد کنید.");
  const { keyword, domain } = a;
  const { choices, list } = candidates(a, groups);
  const saved = related(keyword, a.keywords).slice(0, 70);
  const planned = related(keyword, planTerms).slice(0, 50);
  stage("خواندن منابع وب و صفحات رقبا برای «" + keyword + "»…");
  const issues: string[] = [];
  if (!plans) issues.push("برنامه‌های قبلی دریافت نشد.");
  if (a.storedCount === null) issues.push("فهرست کلمات دریافت نشد.");
  if (a.status !== "connected") issues.push("دادهٔ سرچ کنسول در دسترس نبود.");
  if (a.incomplete) issues.push("بررسی بعضی صفحات کامل نشد.");
  const { references, terms, matches } = await readStudies(
    client,
    projectId,
    a,
    issues,
  );
  stage("انتخاب پیلار، تفکیک هدف جست‌وجو و بررسی هم‌پوشانی صفحات…");
  const decision = await decideBlueprint({
    data: {
      projectId,
      keyword,
      planned,
      saved,
      pages: list.map((p, i) => {
        const c = choices.find((ch) => identity(ch.page) === identity(p));
        const m = choices
          .flatMap((ch) => ch.members)
          .find((member) => identity(member.page) === identity(p));
        return {
          title: p.title.slice(0, 180),
          terms: p.bodyTerms?.slice(0, 25).map((t) => t.slice(0, 48)) ?? [],
          pillar: !!c,
          signals: c
            ? signals(c)
            : JSON.stringify({
                id: i,
                existing: groups.some((g) =>
                  g.pages.some((q) => identity(q) === identity(p)),
                ),
                reason: m?.reason,
                topic: m?.insight?.topic,
                conflict: m?.insight?.review,
              }).slice(0, 600),
        };
      }),
      references: references.slice(0, 8).map((r) => ({
        title: r.title.slice(0, 200),
        excerpt: r.excerpt.slice(0, 900),
      })),
      themes: terms.slice(0, 12).map((t) => t.slice(0, 80)),
    },
  }).catch(() => {
    issues.push("درخواست تحلیل نهایی به نتیجه نرسید.");
    return null;
  });
  if (!decision)
    issues.push(
      "تحلیل نهایی مهارت‌های سئو تکمیل نشد. این پیش‌نویس از تطبیق صفحات و شواهد در دسترس ساخته شده است.",
    );
  const pick =
    choices.find((c) => c.approved) ??
    choices.find(
      (c) => decision?.pillar != null && list[decision.pillar] === c.page,
    ) ??
    (choices.length === 1 ? choices[0] : undefined);
  const existing = groups.find(
    (g) =>
      g.pillar.pillarTopics?.some(
        (t) => normalizeTopicText(t) === normalizeTopicText(keyword),
      ) ||
      (pick &&
        [
          identity(pick.page),
          ...pick.aliases.map((url) => clusterLinkUrlKey(url)),
        ].includes(identity(g.pillar))),
  );
  const pillar = existing?.pillar ?? pick?.page;
  const selected = new Set(
    decision?.members.flatMap((i) => (list[i] ? [identity(list[i])] : [])) ??
      [],
  );
  const reserved = new Set(
    groups.flatMap((g) => [g.pillar, ...g.pages].map(identity)),
  );
  const excluded = new Set([
    ...a.search.conflicts.flatMap((c) => c.pages.map(identity)),
    ...(pick?.aliases ?? []).map((url) => clusterLinkUrlKey(url)),
    ...(pillar ? [identity(pillar)] : []),
    ...reserved,
  ]);
  const base = pick?.members ?? [];
  const extra = list
    .filter(
      (page) =>
        pillar &&
        selected.has(identity(page)) &&
        !excluded.has(identity(page)) &&
        !base.some((m) => identity(m.page) === identity(page)) &&
        !sameTopicTitle(page.title, pillar.title) &&
        relevantSupport({ ...pillar, pillarTopics: [keyword] }, page),
    )
    .map((page) => ({
      page,
      reason: "ارتباط متن صفحه با موضوع و پیشنهاد مهارت‌های سئو",
      insight: null,
    }));
  const options = [...base, ...extra].map((m) => {
    const webTopic = matches.find((t) => t.page?.url === m.page.url);
    const supported = [...saved, ...planned].some((t) =>
      sameTopicTitle(t, m.page.title),
    );
    return {
      ...m,
      score:
        Number(selected.has(identity(m.page))) * 4 +
        Number(!!webTopic) * 2 +
        Number(supported),
      why: [
        m.reason,
        webTopic &&
          "پوشش «" +
            webTopic.term +
            "» در " +
            webTopic.evidence.length.toLocaleString("fa") +
            " منبع",
        supported && "کلمات پروژه",
        m.insight?.review && "احتمال رقابت داخلی",
      ]
        .filter(Boolean)
        .join(" · "),
    };
  });
  const members = sort(
    options,
    (left, right) => right.score - left.score,
  ).filter(
    (m) =>
      !m.insight?.review &&
      !/^(?:فروشگاه|سبد خرید|حساب کاربری|تماس با ما|shop|cart)(?:\s*[|»]|$)/i.test(
        m.page.title.trim(),
      ) &&
      !excluded.has(identity(m.page)) &&
      (!decision ? m.score > 0 : selected.has(identity(m.page))),
  );
  const pages = [
    ...(existing?.pages ?? []),
    ...members.map((m) => m.page),
  ].slice(0, 20);
  const suggestions = decision?.gaps ?? [...planned, ...saved];
  const allPages = [
    ...inventory,
    ...list,
    ...a.inspected,
    ...a.knownPages,
    ...groups.flatMap((g) => [g.pillar, ...g.pages]),
  ];
  const match = pageMatcher(domain, allPages);
  const relatedPages = [
    ...new Set([...suggestions, ...saved, ...planned]),
  ].flatMap((term) => {
    const found = match(term) ?? match(intentLabel(term));
    return found?.related ? [{ term, url: found.url }] : [];
  });
  const gaps = uncovered(keyword, suggestions, allPages)
    .filter((t) => !match(t) && !match(intentLabel(t)))
    .slice(0, 6);
  return {
    keyword,
    domain,
    issues,
    relatedPages,
    reason: describePick(pillar, pick, keyword),
    topics: a.topics,
    options,
    choices,
    list,
    existing,
    pillar,
    pages,
    planned: [...new Set([...(existing?.planned ?? []), ...gaps])].slice(0, 20),
    references,
    terms,
    summary: [
      a.inspected.length + " صفحهٔ خوانده‌شده",
      saved.length + " عبارت مرتبط",
      planned.length + " عبارت از برنامه‌ها",
      references.length + " منبع",
      a.status === "connected" ? "سرچ کنسول بررسی شد" : "",
    ]
      .filter(Boolean)
      .join(" · ")
      .replace(/\d+/g, (n) => Number(n).toLocaleString("fa")),
  };
}
export type Blueprint = Awaited<ReturnType<typeof buildBlueprint>>;

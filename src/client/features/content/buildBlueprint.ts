import type { QueryClient } from "@tanstack/react-query";
import { relevantSupport } from "@/shared/clusterEvidence";
import { pageMatcher } from "@/shared/pageMatcher";
import { sort } from "remeda";
import {
  type prepareBlueprint,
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
import { describePick, signals, researchCandidates } from "./blueprintEvidence";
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
  {
    groups,
    inventory,
    working,
    ideas = [],
  }: {
    groups: ContentCluster[];
    inventory: Page[];
    working?: ContentCluster;
    ideas?: string[];
  },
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
  const {
    a,
    choices,
    list: pool,
  } = await researchCandidates(
    projectId,
    requested,
    planTerms.filter((t) => t.length <= 100).slice(0, 100),
    groups,
    stage,
  );
  const { keyword, domain } = a;
  const list = working
    ? [working.pillar, ...working.pages, ...pool]
        .filter(
          (p, i, all) =>
            all.findIndex((q) => identity(p) === identity(q)) === i,
        )
        .slice(0, 40)
    : pool;
  const saved = related(keyword, a.keywords).slice(0, 70);
  const planned = [
    ...new Set([
      ...ideas.filter((t) => t.trim().length >= 2 && t.length <= 100),
      ...related(keyword, planTerms),
    ]),
  ].slice(0, 50);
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
          pillar: working ? i === 0 : !!c,
          signals: c
            ? signals(c)
            : JSON.stringify({
                id: i,
                existing:
                  !!working?.pages.some((q) => identity(q) === identity(p)) ||
                  groups.some((g) =>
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
  const pick = working
    ? choices.find((c) => identity(c.page) === identity(working.pillar))
    : (choices.find((c) => c.approved) ??
      choices.find(
        (c) => decision?.pillar != null && list[decision.pillar] === c.page,
      ) ??
      choices.find((c) => c.primary));
  const existing = working
    ? groups.find((g) => identity(g.pillar) === identity(working.pillar))
    : groups.find(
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
  const pillar = working?.pillar ?? existing?.pillar ?? pick?.page;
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
    ...(working?.pages ?? existing?.pages ?? []),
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
    reason: working
      ? "پیلار انتخابی شما حفظ شد. پیشنهادها با توجه به همین صفحه و زیرموضوع‌های آن بررسی شدند."
      : describePick(pillar, pick, keyword),
    topics: a.topics,
    options,
    choices,
    list,
    existing,
    pillar,
    pages,
    planned: [
      ...new Set([...(working?.planned ?? existing?.planned ?? []), ...gaps]),
    ].slice(0, 20),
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

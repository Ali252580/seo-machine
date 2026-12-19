import { z } from "zod";
import {
  clusterLinkUrlKey,
  contentClustersSchema,
  isEditorialPage,
  sameSitePage,
  type ContentCluster,
} from "./contentClusters";
import { phraseKey } from "./iranKeywordResearch";

export function mapProblem(
  next: ContentCluster[],
  domain: string,
  previous: ContentCluster[] = [],
) {
  const before = new Set(previous.map((group) => JSON.stringify(group)));
  const keys = next.map((group) => clusterLinkUrlKey(group.pillar.url));
  for (const group of next) {
    if (before.delete(JSON.stringify(group))) continue;
    const name = "گروه «" + group.pillar.title + "»";
    const key = clusterLinkUrlKey(group.pillar.url);
    if (keys.filter((k) => k === key).length > 1)
      return (
        name + " برای همین پیلار قبلاً ثبت شده است. گروه موجود را اصلاح کنید."
      );
    const seen = new Set<string>();
    for (const page of [group.pillar, ...group.pages]) {
      const id = clusterLinkUrlKey(page.url);
      const label = "صفحهٔ «" + page.title + "» در " + name;
      if (!id || !sameSitePage(page.url, domain))
        return label + " نشانی معتبری در دامنهٔ این پروژه ندارد.";
      if (seen.has(id))
        return label + " تکراری است. یکی از دو نشانی را بردارید.";
      seen.add(id);
    }
  }
  return null;
}

const transfer = z.object({
  group: contentClustersSchema.element,
  aliases: z.array(z.string().url().max(1000)).max(10).default([]),
});
export function previewGroup(
  text: string,
  domain: string,
  existing: ContentCluster[],
) {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    return { error: "فایل JSON خوانده نشد." } as const;
  }
  const parsed = transfer.safeParse(value);
  if (!parsed.success)
    return {
      error:
        "فایل باید یک گروه با پیلار، عنوان و نشانی معتبر و حداکثر ۲۰ صفحهٔ پشتیبان داشته باشد.",
    } as const;
  const { group, aliases } = parsed.data;
  const issue = mapProblem([group], domain);
  if (issue) return { error: issue } as const;
  if (
    [group.pillar, ...group.pages].some(
      (page) =>
        !isEditorialPage(page.url) ||
        !page.title.trim() ||
        page.bodyKind === "visual" ||
        page.bodyKind === "thin",
    )
  )
    return {
      error: "صفحهٔ سیستمی، بدون عنوان، گالری یا کم‌متن را از فایل بردارید.",
    } as const;
  if (
    aliases.some((url) => !sameSitePage(url, domain) || !clusterLinkUrlKey(url))
  )
    return {
      error: "نشانی جایگزین پیلار باید متعلق به همین سایت باشد.",
    } as const;
  const keys = new Set(
    [group.pillar.url, ...aliases].map((url) => clusterLinkUrlKey(url)),
  );
  if (group.pages.some((p) => keys.has(clusterLinkUrlKey(p.url))))
    return { error: "خود پیلار در صفحه‌های پشتیبان تکرار شده است." } as const;
  const topics = new Set(group.pillar.pillarTopics?.map(phraseKey));
  const previous = existing.find(
    (c) =>
      keys.has(clusterLinkUrlKey(c.pillar.url)) ||
      c.pillar.pillarTopics?.some((t) => topics.has(phraseKey(t))),
  );
  if (previous)
    return {
      error:
        "گروه «" +
        previous.pillar.title +
        "» از قبل برای این پیلار یا موضوع ثبت شده است. آن را اصلاح کنید یا پس از بررسی حذف کنید.",
    } as const;
  if (existing.length >= 20)
    return { error: "نقشه حداکثر ۲۰ گروه دارد." } as const;
  return { group } as const;
}

import { sameSitePage } from "@/shared/contentClusters";
export { pageMatcher } from "@/shared/pageMatcher";
import { z } from "zod";
type Page = { url: string; title?: string | null };
const items = z.array(z.object({ url: z.string(), title: z.string() }));
const categories = z.array(z.object({ link: z.string(), name: z.string() }));

// Read public titles, never send a project's saved keywords to a search endpoint.
export async function publicTitles(domain: string): Promise<Page[]> {
  const { readPublicText } = await import("@/server/lib/scrape");
  const origin = new URL(domain.includes("://") ? domain : "https://" + domain)
    .origin;
  const rest = async (path: string) => {
    try {
      return JSON.parse(
        (await readPublicText(origin + "/wp-json/wp/v2/" + path)) ?? "null",
      ) as unknown;
    } catch {
      return null;
    }
  };
  const list = async (kind: string, page: number) => {
    const result = items.safeParse(
      await rest(
        "search?subtype=" +
          kind +
          "&per_page=100&_fields=title,url&page=" +
          page,
      ),
    );
    return result.success ? result.data : [];
  };
  const [first, staticPages, terms] = await Promise.all([
    list("post", 1),
    list("page", 1),
    rest("categories?per_page=100&_fields=link,name"),
  ]);
  const more =
    first.length === 100
      ? await Promise.all([2, 3, 4, 5].map((n) => list("post", n)))
      : [];
  const archives = categories.safeParse(terms);
  return [
    ...first,
    ...more.flat(),
    ...staticPages,
    ...(archives.success
      ? archives.data.map((t) => ({ url: t.link, title: t.name }))
      : []),
  ].filter((p) => sameSitePage(p.url, domain));
}

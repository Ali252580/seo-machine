import { readSetupPage } from "@/server/lib/scrape";
import { host } from "./marketTargets";
import { pageKey } from "./setupPages";
export type Page = {
  url: string;
  title: string;
  excerpt: string;
  phone: boolean;
  localSchema: boolean;
  contact?: string;
};
function findContact(html: string, base: string) {
  for (const [, href] of html.matchAll(
    /<a\b[^>]*?\shref\s*=\s*["']([^"']{1,2048})["']/gi,
  )) {
    if (!URL.canParse(href, base)) continue;
    const u = new URL(href, base);
    if (
      host(u.href) === host(base) &&
      pageKey(u.href, host(base)) &&
      /^\/(?:fa\/)?(?:contact(?:-us)?|تماس(?:-با-ما)?)\/?$/i.test(
        decodeURI(u.pathname),
      )
    )
      return u.href;
  }
  return undefined;
}
export async function inspect(url: string): Promise<Page | null> {
  let contact: string | undefined;
  let phone = false,
    localSchema = false;
  const { page } = await readSetupPage(url, host(url), (html, finalUrl) => {
    contact = findContact(html, finalUrl || url);
    phone = /href\s*=\s*["']tel:/i.test(html);
    localSchema =
      /"@type"\s*:\s*"(LocalBusiness|HomeAndConstructionBusiness|Plumber|Electrician|HVACBusiness)"/i.test(
        html,
      );
  }).catch(() => ({ page: null }));
  if (!page || host(page.url) !== host(url) || page.url.length > 2048)
    return null;
  return {
    url: page.url,
    title: (page.title ?? "").slice(0, 170),
    excerpt: page.text.slice(0, 3200),
    contact,
    phone,
    localSchema,
  };
}

export async function readProjectSample(
  domain: string,
  keys: { url: string }[],
) {
  const root = "https://" + domain + "/";
  const primary = await inspect(root);
  if (primary) return primary;
  const urls = keys
    .map((p) => p.url)
    .filter((u) => pageKey(u, domain) && pageKey(u, domain) !== "/")
    .slice(0, 3);
  return (await Promise.all(urls.map(inspect))).find(Boolean) ?? null;
}

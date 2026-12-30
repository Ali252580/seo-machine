import { marketSignals } from "./marketSignals";
import { readSetupPage } from "@/server/lib/scrape";
import { host } from "./marketTargets";
import { pageKey } from "./setupPages";
export type Page = {
  url: string;
  title: string;
  excerpt: string;
  phone: boolean;
  telCount?: number;
  outbound?: string[];
  localSchema: boolean;
  contact?: string;
  policy?: string;
};
export async function inspect(url: string): Promise<Page | null> {
  let signals: Pick<Page, "phone" | "contact" | "localSchema" | "policy"> = {
    phone: false,
    localSchema: false,
  };
  const { page } = await readSetupPage(
    url,
    host(url),
    (html, finalUrl) => {
      signals = marketSignals(html, finalUrl || url);
    },
    true,
  ).catch(() => ({ page: null }));
  if (!page || host(page.url) !== host(url) || page.url.length > 2048)
    return null;
  return {
    url: page.url,
    title: (page.title ?? "").slice(0, 170),
    excerpt: page.text.slice(0, 3200),
    ...signals,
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

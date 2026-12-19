import { GscService } from "@/server/features/gsc/services/GscService";
import { discoverSiteUrls } from "@/server/lib/scrape";

export async function projectSiteIndex(
  projectId: string,
  domain: string,
  limit: number,
) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let maps: string[] | null = null;
  try {
    maps = await Promise.race([
      GscService.listProjectSitemaps(projectId, domain),
      new Promise<null>((r) => {
        timer = setTimeout(() => r(null), 5000);
      }),
    ]);
  } catch {
    maps = null;
  } finally {
    clearTimeout(timer);
  }
  const index = await discoverSiteUrls(domain, limit, "cluster", maps ?? []);
  return { ...index, registered: maps?.length ?? null };
}

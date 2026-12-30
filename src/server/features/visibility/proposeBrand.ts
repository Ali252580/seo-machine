import { getCache } from "@vercel/functions";
import { z } from "zod";
import { sha256Hex } from "@/server/lib/audit/ids";
import { profileSchema } from "@/shared/visibility/profile";
import type { Scope } from "./scope";
import { current } from "./store";
import { brandProject, prefill } from "./prefill";
import { collectBrand, siteDraft } from "./siteBrand";
import { brandNetwork } from "./brandNetwork";

const cache = getCache({
  namespace: "visibility-suggestion-v1",
  keyHashFunction: (key) => key,
});
const freshMs = 10 * 60 * 1000;
const fallbackSeconds = 6 * 60 * 60;
const entry = z.object({
  key: z.string(),
  at: z.number(),
  profile: profileSchema.omit({ competitors: true, confirmed: true }).extend({
    pages: z.array(
      profileSchema.shape.pages.element.extend({ answer: z.string() }),
    ),
    sources: z.array(z.object({ url: z.string().url(), title: z.string() })),
    excluded: z.number(),
    projectLabel: z.boolean(),
  }),
});
type Project = NonNullable<Awaited<ReturnType<typeof brandProject>>>;
type Saved = Awaited<ReturnType<typeof current>>;
type ScanResult = {
  profile: ReturnType<typeof siteDraft>;
  at: number;
  source: "live" | "recent" | "fallback" | "partial";
};
const running = new Map<string, Promise<ScanResult | null>>();

// Caching is optional and must never block the actual scan.
async function bounded<T>(task: () => Promise<T>) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      task(),
      new Promise<null>((resolve) => {
        timer = setTimeout(() => resolve(null), 500);
      }),
    ]);
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}
async function scan(
  key: string,
  c: Scope,
  project: Project,
  saved: Saved,
): Promise<ScanResult | null> {
  const parsed = entry.safeParse(await bounded(() => cache.get(key)));
  const last =
    parsed.success &&
    parsed.data.key === key &&
    Date.now() - parsed.data.at < fallbackSeconds * 1000
      ? parsed.data
      : null;
  if (last && Date.now() - last.at < freshMs)
    return { profile: last.profile, at: last.at, source: "recent" };
  const { nodePageFetch } = await import("@/server/lib/audit/node-fetch");
  const prior = saved?.profile.pages ?? [];
  const hints = prior.length >= 4 ? [] : ((await prefill(c))?.pages ?? []);
  const network = brandNetwork(nodePageFetch);
  const site = await collectBrand(
    c.host,
    network.fetchPage,
    [...prior, ...hints].map((p) => p.url),
  );
  if (!site) {
    if (network.unavailable && last)
      return { profile: last.profile, at: last.at, source: "fallback" };
    if (last && !network.unavailable) await bounded(() => cache.delete(key));
    return null;
  }
  const profile = siteDraft(site, project, saved?.profile);
  const at = Date.now();
  if (network.unavailable) {
    // Never replace a complete cached proposal with a partial one.
    if (last) return { profile: last.profile, at: last.at, source: "fallback" };
    return { profile, at, source: "partial" };
  }
  if (entry.safeParse({ profile, at, key }).success) {
    await bounded(() =>
      cache.set(
        key,
        { profile, at, key },
        { ttl: fallbackSeconds, name: "brand-suggestion" },
      ),
    );
  }
  return { profile, at, source: "live" };
}

export async function proposeBrand(c: Scope) {
  if (!c.manage) return null;
  const [project, saved] = await Promise.all([brandProject(c), current(c)]);
  if (!project) return null;
  const version = saved?.version ?? 0;
  const key = await sha256Hex(
    JSON.stringify([
      c.organizationId,
      c.projectId,
      c.host,
      project,
      saved?.id,
      version,
      !!c.blocked?.includes("context"),
    ]),
  );
  let task = running.get(key);
  if (!task) {
    task = scan(key, c, project, saved).finally(() => running.delete(key));
    running.set(key, task);
  }
  const result = await task;
  return result ? { ...result, host: c.host, version } : null;
}

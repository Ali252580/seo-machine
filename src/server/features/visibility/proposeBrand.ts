import type { Scope } from "./scope";
import { current } from "./store";
import { prefill } from "./prefill";
import { collectBrand, siteDraft } from "./siteBrand";

export async function proposeBrand(c: Scope) {
  if (!c.manage) return null;
  const [project, saved] = await Promise.all([prefill(c), current(c)]);
  if (!project) return null;
  const { nodeAuditFetch } = await import("@/server/lib/audit/node-fetch");
  const deadline = Date.now() + 24000;
  const site = await collectBrand(
    c.host,
    (url) => {
      if (Date.now() > deadline) throw new Error("Brand scan time limit");
      return nodeAuditFetch(url);
    },
    [...(saved?.profile.pages ?? []), ...project.pages].map((p) => p.url),
  );
  if (!site) return null;
  return {
    version: saved?.version ?? 0,
    host: c.host,
    profile: siteDraft(site, project, saved?.profile),
  };
}

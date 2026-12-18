import { hostOf, type OrganicHit } from "./competitionSnapshot";
import { readPages } from "@/server/lib/scrape";

// Compare the same bounded article excerpt across runs, without retaining its text.
async function fingerprint(url: string) {
  const { pages } = await readPages([url], 1, { articleBody: true });
  const text = pages[0]?.text.replace(/\s+/gu, " ").trim();
  if (
    !text ||
    text.length < 300 ||
    /captcha|just a moment|checking your browser|access denied/i.test(text)
  )
    return;
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(text),
  );
  return Array.from(new Uint8Array(digest), (n) =>
    n.toString(16).padStart(2, "0"),
  ).join("");
}

export async function createPageSampler(projectId: string, deadline: number) {
  const domains =
    await import("@/server/features/project-context/repositories/ProjectContextRepository")
      .then(({ ProjectContextRepository }) =>
        ProjectContextRepository.listCompetitors(projectId),
      )
      .then((rows) => rows.map((row) => hostOf(row.domain)).filter(Boolean))
      .catch(() => [] as string[]);
  const cache = new Map<string, Promise<string | undefined>>();
  // At most six unique public pages per run. Optional evidence must not stall rank collection.
  let stop = 0;
  return async (hits: OrganicHit[]) => {
    if (!domains.length || !hits.length) return;
    const pending: Promise<void>[] = [];
    for (const hit of hits) {
      const url = hit.url;
      const host = hostOf(url);
      if (
        !/^https?:\/\//i.test(url) ||
        !domains.some((d) => host === d || host.endsWith("." + d))
      )
        continue;
      stop ||= Math.min(Date.now() + 6000, deadline - 5000);
      if (!cache.has(url) && cache.size < 6 && Date.now() < stop)
        cache.set(
          url,
          fingerprint(url).catch(() => undefined),
        );
      const hash = cache.get(url);
      if (hash)
        pending.push(
          hash.then((value) => {
            if (value) hit.contentHash = value;
          }),
        );
    }
    if (!pending.length) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      await Promise.race([
        Promise.all(pending),
        new Promise<void>((resolve) => {
          timer = setTimeout(resolve, Math.max(0, stop - Date.now()));
        }),
      ]);
    } finally {
      clearTimeout(timer);
    }
  };
}

import { z } from "zod";

export type OrganicHit = {
  position: number;
  url: string;
  title?: string | null;
  contentHash?: string;
};
type Market = {
  domain: string;
  locationCode: number;
  languageCode: string;
  locationName?: string | null;
  serpDepth: number;
};

const marker = z.object({
  version: z.literal("organic-1"),
  market: z.string(),
  source: z.string(),
  hits: z
    .array(
      z.object({
        position: z.number().int().positive(),
        url: z.string().max(2048),
        title: z.string().max(180),
        contentHash: z.string().optional(),
      }),
    )
    .max(100),
});

export function hostOf(value: string) {
  try {
    const url = new URL(value.includes("://") ? value : "https://" + value);
    return /^https?:$/.test(url.protocol) && !url.username && !url.password
      ? url.hostname.toLowerCase().replace(/^www\./, "")
      : "";
  } catch {
    return "";
  }
}

function marketKey(market: Market) {
  return JSON.stringify([
    hostOf(market.domain),
    market.locationCode,
    market.languageCode,
    market.locationName ?? null,
    market.serpDepth,
  ]);
}

// Keep legacy string tags readable. The non-string entry is ignored by parseSerpFeatures.
// Only pages actually received are evidence. A missing competitor has no inferred position.
export function encodeRankSnapshot(
  market: Market,
  result: {
    serpFeatures: string[];
    organic?: OrganicHit[];
    provider?: string;
  },
) {
  const tags = result.serpFeatures;
  const hits = (result.organic ?? [])
    .filter(
      (hit) =>
        hit.position > 0 &&
        hit.position <= market.serpDepth &&
        hit.url.length <= 2048 &&
        /^https?:\/\//i.test(hit.url) &&
        hostOf(hit.url),
    )
    .slice(0, 100)
    .map(({ position, url, title, contentHash }) => ({
      position,
      url,
      title: (title ?? "").trim().slice(0, 180),
      contentHash,
    }));
  if (!hits.length && !result.provider && !result.organic)
    return tags.length ? JSON.stringify(tags) : null;
  return JSON.stringify([
    ...tags,
    {
      version: "organic-1",
      market: marketKey(market),
      source: result.provider ?? "dataforseo",
      hits,
    },
  ]);
}

export function readRankSnapshot(raw: string | null, market: Market) {
  if (!raw || !raw.includes('"organic-1"')) return null;
  try {
    const list: unknown = JSON.parse(raw);
    if (!Array.isArray(list)) return null;
    const parsed = marker.safeParse(list.at(-1));
    if (!parsed.success || parsed.data.market !== marketKey(market))
      return null;
    return parsed.data;
  } catch {
    return null;
  }
}

export function observation(
  raw: string | null,
  market: Market,
  position: number | null,
  runId: string,
) {
  const sample = readRankSnapshot(raw, market);
  const actualListings = sample
    ? new Set(
        sample.hits
          .filter((h) => h.position <= market.serpDepth && !!hostOf(h.url))
          .map((h) => h.position),
      ).size
    : null;
  const status =
    position != null && position > 0
      ? ("FOUND" as const)
      : actualListings === market.serpDepth && actualListings > 0
        ? ("NOT_IN_OBSERVED_DEPTH" as const)
        : ("INSUFFICIENT_RESULTS" as const);
  return {
    status,
    actualListings,
    runId,
    depth: market.serpDepth,
    source: sample?.source ?? null,
  };
}

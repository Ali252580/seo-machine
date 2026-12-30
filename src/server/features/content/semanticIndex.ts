import { sort } from "remeda";
import { z } from "zod";
import {
  clusterLinkUrlKey,
  clusterSearchTopic,
  isEditorialPage,
  normalizeTopicText,
  sameSitePage,
  type DiscoveredClusterPage,
} from "@/shared/contentClusters";
import { isArchive, pageTypeOf, typeLabels } from "@/shared/clusterPageType";

export const embeddingModel = "text-embedding-3-small";
export const dimensions = 256;
const record = z.object({
  title: z.string(),
  text: z.string(),
  url: z.string().optional(),
  kind: z.string(),
  topics: z.array(z.string()).optional(),
  eligible: z.boolean(),
  indexedAt: z.string().optional(),
  vector: z.string().length(dimensions).optional(),
});
export const indexSchema = z.object({
  projectId: z.string(),
  domain: z.string(),
  model: z.literal(embeddingModel),
  updated: z.string(),
  rules: z.string(),
  docs: z.array(record).max(1250),
  tokens: z.number(),
  credits: z.number(),
  costUsd: z.number(),
  runs: z.number(),
});
export type Index = z.infer<typeof indexSchema>;
type Doc = z.infer<typeof record>;
type Page = DiscoveredClusterPage;
const norm = normalizeTopicText;
const clean = (value: string) =>
  value
    .replace(/<[^>]*>/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 160);
export function inventory(domain: string, pages: Page[], keywords: string[]) {
  const docs: Doc[] = [];
  const keys = new Set<string>();
  for (const p of pages) {
    const url = p.canonicalUrl || p.url;
    if (
      !sameSitePage(p.url, domain) ||
      !sameSitePage(url, domain) ||
      !isEditorialPage(url) ||
      !isEditorialPage(p.url)
    )
      continue;
    const dest = new URL(url);
    if (
      dest.port ||
      dest.search ||
      dest.pathname === "/" ||
      /\.(png|jpe?g|gif|webp|pdf|svg|zip|xml|mp4)\/?$/i.test(dest.pathname)
    )
      continue;
    dest.hash = "";
    const key = clusterLinkUrlKey(dest.href);
    if (!key || keys.has(key)) continue;
    const title = clean(
      p.title.split(/\s+[»|]\s+/)[0] || clusterSearchTopic(url),
    );
    if (!norm(title)) continue;
    keys.add(key);
    const type = pageTypeOf(p);
    const eligible =
      !isArchive(type) &&
      type !== "portfolio" &&
      type !== "product" &&
      p.bodyKind !== "visual" &&
      p.bodyKind !== "thin";
    const text = norm(
      [
        title,
        ...(p.pillarTopics ?? []).slice(0, 4),
        ...(p.bodyTerms ?? []).slice(0, 36),
      ].join(" "),
    ).slice(0, 290);
    const topics = p.pillarTopics?.map(norm);
    docs.push({
      title,
      url: dest.href,
      topics,
      kind: topics?.length
        ? "پیلار ثبت‌شده"
        : type === "unknown" && p.bodyKind !== "text"
          ? "نیازمند بررسی"
          : typeLabels[type],
      text,
      eligible,
    });
    if (docs.length >= 1000) break;
  }
  for (const keyword of keywords.slice(0, 250)) {
    const text = norm(keyword);
    if (!text || keys.has("q:" + text)) continue;
    keys.add("q:" + text);
    docs.push({
      text,
      title: clean(keyword),
      kind: "کلمهٔ ذخیره‌شده",
      eligible: true,
    });
  }
  return docs;
}
export function batch(docs: Doc[], previous?: Index) {
  const vectors = new Map(
    previous?.docs.filter((d) => d.vector).map((d) => [d.text, d.vector]),
  );
  const inputs = new Set<string>();
  const encoder = new TextEncoder();
  let bytes = 0;
  for (const d of [
    ...docs.slice(0, 30),
    ...docs.filter((item) => !item.url),
    ...docs.slice(30),
  ]) {
    if (vectors.has(d.text) || inputs.has(d.text)) continue;
    const size = encoder.encode(d.text).length;
    if (bytes + size > 30000 || inputs.size >= 400) break;
    inputs.add(d.text);
    bytes += size;
  }
  return { inputs: [...inputs], vectors };
}
export function compress(values: number[]) {
  const scale = Math.max(...values.map(Math.abs));
  if (!scale || !Number.isFinite(scale) || values.length !== dimensions)
    throw new Error("Invalid embedding");
  return values
    .map((x) => String.fromCharCode(128 + Math.round((127 * x) / scale)))
    .join("");
}
function similarity(a: string, b: string) {
  let dot = 0,
    aa = 0,
    bb = 0;
  for (let i = 0; i < dimensions; i++) {
    const x = a.charCodeAt(i) - 128,
      y = b.charCodeAt(i) - 128;
    dot += x * y;
    aa += x * x;
    bb += y * y;
  }
  return dot / Math.sqrt(aa * bb) || 0;
}
export function synonymsFor(rules: string, phrase: string) {
  const key = " " + norm(phrase) + " ";
  return [
    ...new Set(
      rules.split(/\r?\n/).flatMap((line) => {
        const parts = line
          .split("=")
          .map(norm)
          .filter((v) => v.length >= 2 && v.length <= 80);
        return parts.length > 1 &&
          parts.some((p) => key.includes(" " + p + " "))
          ? parts
          : [];
      }),
    ),
  ].slice(0, 10);
}
function overlap(query: string, text: string) {
  if (!query || !text) return 0;
  if (query === text) return 1;
  if ((" " + text + " ").includes(" " + query + " ")) return 0.85;
  const set = new Set(text.split(" "));
  const words = query.split(" ").filter((t) => t.length >= 2);
  const hits = words.filter((w) => set.has(w)).length;
  return hits < 2 ? 0 : (0.75 * hits) / words.length;
}
export function matches(
  index: Index | undefined,
  phrase: string,
  aliases: string[] = [],
) {
  const q = norm(phrase);
  if (!index || q.length < 2) return [];
  const equivalents = [
    ...new Set([...synonymsFor(index.rules, q), ...aliases.map(norm)]),
  ];
  const terms = [
    ...new Set([
      q,
      ...equivalents.flatMap((t) =>
        (" " + q + " ").includes(" " + t + " ")
          ? equivalents.map((other) =>
              (" " + q + " ").replace(" " + t + " ", " " + other + " ").trim(),
            )
          : [],
      ),
    ]),
  ];
  const docs = index.docs.filter((d) => d.eligible);
  const anchor =
    docs.find((d) => d.vector && d.text === q) ??
    docs.find((d) => d.vector && d.topics?.some((t) => terms.includes(t))) ??
    docs.find((d) => d.vector && terms.includes(norm(d.title)));
  const ranked = docs.flatMap((d) => {
    if (!d.url && d.text === q) return [];
    const approved = d.topics?.some((t) => terms.includes(t));
    const lexical = approved
      ? 1
      : Math.max(...terms.map((t) => overlap(t, norm(d.title))));
    const sim =
      anchor !== d && anchor?.vector && d.vector
        ? similarity(anchor.vector, d.vector)
        : 0;
    if (lexical < 0.6 && sim < 0.68) return [];
    return [
      {
        title: d.title,
        url: d.url,
        kind: d.kind,
        semantic: sim >= 0.68,
        score: lexical * 0.6 + sim * 0.4 + (approved ? 0.6 : 0),
      },
    ];
  });
  return sort(ranked, (a, b) => b.score - a.score).slice(0, 20);
}

import { isRecord } from "../storedFields";
import type { PageHints } from "@/shared/visibility/pageSchema";
import { publicUrl, urlKey } from "./urls";

const brandTypes = new Set([
  "Organization",
  "LocalBusiness",
  "Corporation",
  "ProfessionalService",
  "Store",
  "OnlineStore",
  "HomeAndConstructionBusiness",
  "Plumber",
  "Electrician",
  "GeneralContractor",
  "HVACBusiness",
  "OnlineBusiness",
  "EducationalOrganization",
  "MedicalOrganization",
  "NGO",
  "Restaurant",
]);
function pageType(type: string) {
  switch (type) {
    case "AboutPage":
    case "ContactPage":
    case "WebPage":
    case "CollectionPage":
    case "ProfilePage":
    case "ItemPage":
    case "FAQPage":
      return type;
  }
}
export function safeNodeId(value: unknown, page: string, target: string) {
  if (
    typeof value !== "string" ||
    !value.trim() ||
    value.length > 600 ||
    /[\s<>\u202a-\u202e\u2066-\u2069]/u.test(value)
  )
    return;
  try {
    const u = new URL(value, page);
    const frag = u.hash;
    u.hash = "";
    if (!publicUrl(u.href) || urlKey(u.href) !== urlKey(target)) return;
    if (frag && !/^#[a-z0-9_.:-]{1,80}$/i.test(frag)) return;
    // Keep absolute IDs byte-for-byte so an existing graph continues to link.
    return value.startsWith(new URL(page).origin + "/") ||
      value.startsWith(new URL(page).origin + "#")
      ? value
      : u.href + frag;
  } catch {
    return;
  }
}
export function schemaEntities(input: unknown, url: string, hints: PageHints) {
  const home = new URL(url).origin + "/";
  const brands: Record<string, unknown>[] = [];
  const seen = new Set<object>();
  function visit(obj: unknown, depth: number) {
    if (
      depth > 7 ||
      seen.size > 600 ||
      !obj ||
      typeof obj !== "object" ||
      seen.has(obj)
    )
      return;
    seen.add(obj);
    if (Array.isArray(obj)) {
      for (const item of obj) visit(item, depth + 1);
      return;
    }
    if (!isRecord(obj)) return;
    const raw = obj["@type"];
    const types = (Array.isArray(raw) ? raw : [raw]).flatMap((v) =>
      typeof v === "string" ? [v.replace(/^https?:\/\/schema\.org\//, "")] : [],
    );
    if (types.some((t) => brandTypes.has(t))) {
      brands.push(obj);
      const id = safeNodeId(obj["@id"], url, home);
      if (id?.includes("#")) hints.organizationId ??= id;
    }
    if (types.includes("WebSite"))
      hints.siteId ??= safeNodeId(obj["@id"], url, home);
    if (types.includes("Article") || types.includes("BlogPosting"))
      hints.article = true;
    for (const type of types) {
      const kind = pageType(type);
      if (!kind) continue;
      const id = safeNodeId(obj["@id"], url, url);
      if (id || obj["@id"] === undefined) {
        hints.pageType ??= kind;
        hints.pageId ??= id;
      }
    }
    for (const k of [
      "@graph",
      "publisher",
      "isPartOf",
      "mainEntity",
      "provider",
      "about",
    ])
      visit(obj[k], depth + 1);
  }
  visit(input, 0);
  return brands;
}
export function readSchemaTag(
  name: string,
  a: Record<string, string>,
  url: string,
  hints: PageHints,
) {
  if (name === "link" && a.rel?.toLowerCase() === "canonical" && a.href) {
    try {
      if (urlKey(new URL(a.href, url).href) !== urlKey(url))
        hints.excluded = true;
    } catch {
      hints.excluded = true;
    }
  }
  if (
    name === "meta" &&
    /^(robots|googlebot)$/i.test(a.name ?? "") &&
    /\b(noindex|none)\b/i.test(a.content ?? "")
  )
    hints.excluded = true;
  if (
    name !== "script" ||
    !/^application\/ld\+json(?:\s*;|$)/i.test(a.type?.trim() ?? "")
  )
    return false;
  const cls = a.class ?? "";
  if (cls.includes("yoast-schema-graph")) hints.generator = "yoast";
  else if (/rank-math-schema|rankmath-schema/.test(cls))
    hints.generator = "rankmath";
  else if (cls.includes("saswp-schema-markup-output"))
    hints.generator = "saswp";
  else hints.generator ??= "other";
  return true;
}

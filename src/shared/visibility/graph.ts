import type { DraftSet } from "@/server/features/visibility/pageDrafts";
type Item = DraftSet["pages"][number];
const ref = (id: string) => ({ "@id": id });
export function graphFor({ org, site }: DraftSet, { type, pageId, url }: Item) {
  const brand = ref(org["@id"]);
  const page = {
    "@type": type,
    "@id": pageId,
    url,
    isPartOf: ref(site["@id"]),
    publisher: brand,
    ...(url === site.url || type === "AboutPage" ? { about: brand } : {}),
    ...(type === "AboutPage" ? { mainEntity: brand } : {}),
  };
  return { "@context": "https://schema.org", "@graph": [org, site, page] };
}
export function graphCode(data: DraftSet, row: Item) {
  return JSON.stringify(graphFor(data, row), null, 2)
    .replaceAll("<", "\\u003c")
    .replaceAll(">", "\\u003e")
    .replaceAll("&", "\\u0026");
}

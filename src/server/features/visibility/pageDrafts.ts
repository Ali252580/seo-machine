import { isEditorialPage } from "@/shared/clusterPages";
import type { Profile } from "@/shared/visibility/profile";
import type { Check } from "@/shared/visibility/identity";
import { publicUrl, urlKey } from "./urls";
import { safeNodeId } from "./schemaHints";

type Brand = Pick<
  Profile,
  | "name"
  | "latin"
  | "about"
  | "contact"
  | "social"
  | "regions"
  | "description"
  | "aliases"
>;
type Input = {
  url: string;
  proof: Check["proof"];
  at?: string;
  source: "profile" | "live" | "crawl";
};
function pageType(url: string, brand: Brand, hint?: string) {
  const key = urlKey(url);
  const path = decodeURI(new URL(url).pathname).replace(/\/$/, "");
  if (
    key === urlKey(publicUrl(brand.about) ?? "") ||
    /^\/(?:about(?:-us)?|درباره-ما)$/i.test(path)
  )
    return "AboutPage";
  if (
    key === urlKey(publicUrl(brand.contact) ?? "") ||
    /^\/(?:contact(?:-us)?|تماس-با-ما)$/i.test(path)
  )
    return "ContactPage";
  if (/^\/(?:blog|وبلاگ|مقالات)$/i.test(path)) return "CollectionPage";
  return hint ?? "WebPage";
}
function identityIds(row: Input, home: string) {
  const p = row.proof;
  const raw = safeNodeId(p?.schema?.organizationId, row.url, home);
  const values = raw
    ? [raw, ...(p?.ids ?? []).filter((id) => id !== new URL(raw, home).href)]
    : (p?.ids ?? []);
  return values.flatMap((value) => {
    const id = safeNodeId(value, row.url, home);
    return id?.includes("#") ? [id] : [];
  });
}
function distinct(ids: string[]) {
  const map = new Map<string, string>();
  for (const id of ids) {
    const key = urlKey(new URL(id).href);
    if (!map.has(key)) map.set(key, id);
  }
  return [...map.values()];
}
function organization(brand: Brand, home: string, id: string) {
  const alternateName = [
    ...new Set(
      [brand.latin, ...brand.aliases].filter(
        (value) => value && value !== brand.name,
      ),
    ),
  ];
  const sameAs = [
    ...new Set(
      brand.social.filter(
        (link) => publicUrl(link) && new URL(link).protocol === "https:",
      ),
    ),
  ];
  return {
    "@type": "Organization",
    "@id": id,
    name: brand.name,
    url: home,
    ...(alternateName.length ? { alternateName } : {}),
    ...(brand.description ? { description: brand.description } : {}),
    ...(sameAs.length ? { sameAs } : {}),
    ...(brand.regions.length ? { areaServed: brand.regions } : {}),
  };
}
function noteFor(row: Input, ambiguous: boolean) {
  const proof = row.proof;
  if (ambiguous)
    return "چند شناسه برای برند وجود دارد. پیش از ادغام، شناسهٔ اصلی و همهٔ ارجاع‌ها را تطبیق دهید.";
  if (!proof?.schema)
    return "ساختار فعلی صفحه هنوز بررسی نشده است. پیش از ادغام، شناسه‌ها را با کد موجود تطبیق دهید.";
  if (proof.identity === "invalid")
    return "خطای خواندن JSON-LD را پیش از ادغام برطرف کنید.";
  if (proof.schema.issue === "visibility")
    return "املای نام برند در متن قابل‌مشاهده با مقدار اسکیما یکسان نیست. متن صفحه را هم بررسی کنید.";
  if (proof.schema.issue === "origin")
    return "دامنهٔ برند در کد فعلی متفاوت است. مطمئن شوید این گره به همین کسب‌وکار تعلق دارد.";
  if (proof.schema.issue === "name")
    return "نام برند را با نام تأییدشدهٔ پروژه تطبیق دهید.";
  if (proof.identity === "missing")
    return "اطلاعات برند در کد بررسی‌شده پیدا نشد.";
  if (proof.idConflict)
    return "شناسهٔ موجود سایت به‌جای شناسهٔ پیش‌فرض در نظر گرفته شد.";
  return "اطلاعات پیشنهادی را با کد فعلی تطبیق دهید.";
}
const ref = (id: string) => ({ "@id": id });
export function pageDrafts(host: string, brand: Brand, inputs: Input[]) {
  const home = publicUrl("https://" + host + "/", host);
  if (!home) return null;
  const sources = new Map<string, Input>();
  for (const row of inputs) {
    const url = publicUrl(row.url, host);
    if (
      !url ||
      !url.startsWith("https://") ||
      !isEditorialPage(url) ||
      row.proof?.schema?.excluded
    )
      continue;
    sources.set(urlKey(url), { ...row, url });
  }
  const rows = [...sources.values()];
  const root = sources.get(home);
  const ordered = root ? [root, ...rows.filter((x) => x !== root)] : rows;
  const orgs = distinct(ordered.flatMap((r) => identityIds(r, home)));
  const sites = distinct(
    ordered.flatMap((r) => {
      const id = safeNodeId(r.proof?.schema?.siteId, r.url, home);
      return id ? [id] : [];
    }),
  );
  const orgId = orgs[0] ?? home + "#organization";
  const siteId =
    sites.find((id) => new URL(id).href !== new URL(orgId).href) ??
    home + (new URL(orgId).href === home + "#website" ? "#site" : "#website");
  const org = organization(brand, home, orgId);
  const site = {
    "@type": "WebSite",
    "@id": siteId,
    url: home,
    publisher: ref(orgId),
  };
  const pages = rows.map((row) => {
    const h = row.proof?.schema;
    const url = row.url;
    const type = pageType(url, brand, h?.pageType);
    const page = safeNodeId(h?.pageId, url, url) ?? url + "#webpage";
    const used = [orgId, siteId].map((i) => new URL(i).href);
    const pageId = used.includes(new URL(page).href)
      ? [url + "#webpage", url + "#page", url + "#document"].find(
          (id) => !used.includes(id),
        )!
      : page;
    const review =
      orgs.length > 1 ||
      sites.length > 1 ||
      !!row.proof?.ids?.some((id) => !safeNodeId(id, url, home)) ||
      h?.issue === "multiple";
    return {
      url,
      type,
      at: row.at ?? null,
      source: row.source,
      generator: h?.generator ?? null,
      observed: {
        org: safeNodeId(h?.organizationId, url, home) ?? null,
        site: safeNodeId(h?.siteId, url, home) ?? null,
        page: safeNodeId(h?.pageId, url, url) ?? null,
        type: h?.pageType ?? null,
      },
      pageId,
      review: review || !h || row.proof?.identity === "invalid" || !!h.issue,
      note: noteFor(row, review),
      articleOnAbout: type === "AboutPage" && !!h?.article,
    };
  });

  return { org, site, pages };
}
export type DraftSet = NonNullable<ReturnType<typeof pageDrafts>>;

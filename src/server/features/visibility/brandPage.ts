import { DomUtils, parseDocument } from "htmlparser2";
import { clean } from "@/shared/visibility/profile";
import { isRecord } from "../storedFields";
import { publicUrl } from "./urls";
export type Link = { url: string; label: string };
const restricted = /\b(?:noindex|none|nosnippet|max-snippet:\s*0)\b/i;
export function plain(s: unknown, max = 140) {
  if (typeof s !== "string") return "";
  const value = s
    .replace(/[\u202a-\u202e\u2066-\u2069]/g, "")
    .replace(/\s+/g, " ")
    .trim();
  return value.length <= max &&
    !/[<>|@]|https?:\/\/|(?:token|secret|password)\s*[:=]|(?:\.{3}|…)$|(?:\d[ -]?){9}/i.test(
      value,
    )
    ? value
    : "";
}
export function absolute(value: string, base: string) {
  try {
    if (!value || value.startsWith("#")) return null;
    const url = new URL(value, base);
    return url.protocol === "https:" &&
      publicUrl(url.href) &&
      decodeURI(url.href).length <= 512
      ? url
      : null;
  } catch {
    return null;
  }
}
function metadata(tags: ReturnType<typeof DomUtils.findAll>, url: string) {
  const identities: Record<string, unknown>[] = [];
  const offerings: string[] = [];
  const areas: string[] = [];
  const social: string[] = [];

  const host = new URL(url).hostname;
  function addSocial(value: unknown) {
    if (typeof value !== "string") return;
    const u = absolute(value, url);
    if (
      u &&
      /^(?:www\.)?(?:instagram\.com|linkedin\.com|youtube\.com|aparat\.com|t\.me|x\.com|twitter\.com|facebook\.com|github\.com)$/i.test(
        u.hostname,
      ) &&
      /^\/(?!(?:share|sharer|post|p|reel|watch|shorts|intent|login|joinchat|s|v)(?:\/|$))(?:(?:company|channel|user|c)\/)?[\p{L}\d._-]+\/?$/u.test(
        decodeURI(u.pathname),
      )
    )
      social.push(u.href);
  }
  function extract(t: (typeof tags)[number]) {
    if (t.name === "script" && t.attribs.type === "application/ld+json") {
      try {
        const data: unknown = JSON.parse(DomUtils.textContent(t));
        const rows = Array.isArray(data)
          ? data
          : isRecord(data) && Array.isArray(data["@graph"])
            ? data["@graph"]
            : [data];
        for (const row of rows.filter(isRecord)) {
          if (
            typeof row.url === "string" &&
            absolute(row.url, url)?.hostname !== host
          )
            continue;
          const types = [row["@type"]].flat();
          if (types.includes("Service") || types.includes("Product"))
            offerings.push(plain(row.name, 75));
          if (
            !types.some((type) =>
              /^(?:Organization|LocalBusiness|Corporation|Store|ProfessionalService|WebSite|OnlineStore)$/i.test(
                String(type),
              ),
            )
          )
            continue;
          identities.push(row);
          for (const item of [row.areaServed].flat())
            areas.push(plain(isRecord(item) ? item.name : item, 60));
          for (const item of [row.sameAs].flat()) addSocial(item);
        }
      } catch {
        /* Ignore incomplete structured data. */
      }
    }
  }
  for (const t of tags) {
    extract(t);
    if (
      ["style", "script", "template", "noscript", "svg", "form"].includes(
        t.name,
      ) ||
      t.attribs.hidden !== undefined ||
      t.attribs["aria-hidden"] === "true" ||
      /display\s*:\s*none|visibility\s*:\s*hidden/i.test(t.attribs.style ?? "")
    )
      DomUtils.removeElement(t);
  }
  return { identities, offerings, areas, social, addSocial };
}
export function readPage(url: string, html: string) {
  const root = parseDocument(html);
  const tags = DomUtils.findAll(() => true, root.children);
  const meta = (key: string) =>
    tags.find(
      (t) =>
        t.name === "meta" &&
        (t.attribs.name || t.attribs.property)?.toLowerCase() === key,
    )?.attribs.content;
  if (
    tags.some(
      (t) =>
        t.name === "meta" &&
        /^(robots|googlebot)$/i.test(t.attribs.name) &&
        restricted.test(t.attribs.content),
    )
  )
    return null;
  const { identities, offerings, areas, social, addSocial } = metadata(
    tags,
    url,
  );
  const links = new Map<string, Link>();
  const host = new URL(url).hostname;
  const visible = DomUtils.findAll(
    (t) => /^(h[1-4]|p|a|img)$/.test(t.name),
    root.children,
  );
  const logos: string[] = [];
  let heading = "";
  for (const t of visible) {
    if (t.name === "img") {
      const alt = t.attribs.alt ?? "";
      if (/logo|لوگو/i.test(alt))
        logos.push(plain(alt.replace(/logo|لوگو(?:ی)?/gi, ""), 60));
      continue;
    }
    if (t.name === "p") continue;
    const label = plain(DomUtils.textContent(t));
    if (t.name !== "a") {
      heading = label;
      continue;
    }
    const u = absolute(t.attribs.href, url);
    if (!u) continue;
    if (u.hostname !== host) {
      addSocial(u.href);
      continue;
    }
    if (
      u.pathname === "/" ||
      links.has(u.href) ||
      /\.(?:jpg|jpeg|png|pdf|zip|webp|mp4)$/i.test(u.pathname)
    )
      continue;
    const title =
      /^(?:اطلاعات بیشتر|ادامه مطلب|بیشتر|read more|learn more|more)$/i.test(
        label,
      )
        ? heading
        : label;
    links.set(u.href, { url: u.href, label: title });
  }
  for (const t of tags)
    if (
      ["nav", "header", "footer", "aside", "button"].includes(t.name) ||
      /^(navigation|banner|contentinfo)$/.test(t.attribs.role ?? "") ||
      (/^(?:div|section|ul)$/.test(t.name) &&
        /(?:^| )(?:breadcrumb|sidebar|menu|footer|related-posts|comment-list|copyright)(?: |$)/i.test(
          t.attribs.class ?? "",
        ))
    )
      DomUtils.removeElement(t);
  const main =
    DomUtils.findOne(
      (t) => t.name === "main" || t.attribs.role === "main",
      root.children,
    ) ??
    DomUtils.findOne((t) => t.name === "article", root.children) ??
    root;
  const titles = DomUtils.findAll(
    (t) => /^h[1-4]$/.test(t.name),
    main.children,
  );
  const h1 = plain(
    DomUtils.textContent(titles.find((t) => t.name === "h1")?.children ?? []),
  );
  const headings = titles
    .map((t) => plain(DomUtils.textContent(t)))
    .filter(Boolean);
  const paragraphs = DomUtils.findAll((t) => t.name === "p", main.children)
    .map((t) => plain(DomUtils.textContent(t), 600))
    .filter((s) => s.length > 40);
  const body = DomUtils.findAll(
    (t) => ["p", "li", "blockquote", "dd", "td"].includes(t.name),
    main.children,
  )
    .map((t) => clean(DomUtils.textContent(t)))
    .filter((s) => s.length >= 30);
  const mainText = clean(DomUtils.textContent(main));
  if (
    !body.length &&
    mainText.length > 120 &&
    !DomUtils.findOne((t) => t.name === "a", main.children)
  )
    body.push(mainText);
  const placeholder =
    /lorem ipsum|dolor sit amet|coming soon|under construction|this is (?:a |an )?(?:sample|example) page|your (?:text|content|headline) here|لورم ایپسوم|متن ساختگی|متن (?:نمونه|آزمایشی)|این یک (?:برگه|صفحه) نمونه|متن خود را (?:در )?اینجا|^به زودی|^در حال ساخت|صفحه (?:مورد نظر )?یافت نشد/i;
  const demo =
    placeholder.test(clean(h1)) ||
    body.some((p) => placeholder.test(p.slice(0, 200))) ||
    /^(hello world|sample page|سلام دنیا|برگه نمونه|صفحه نمونه|404)[!؟]?$/i.test(
      clean(h1),
    );
  const title = DomUtils.textContent(
    tags.find((t) => t.name === "title")?.children ?? [],
  )
    .split(/\s*[|»«–—]\s*|\s+-\s+/)
    .map((s) => plain(s, 90))
    .filter(Boolean);
  return {
    url,
    links: [...links.values()],
    headings,
    h1,
    paragraphs,
    title,
    social,
    areas,
    offerings,
    body,
    demo,
    names: [
      ...identities.flatMap((i) => [
        plain(i.name, 60),
        plain(i.alternateName, 60),
      ]),
      plain(meta("og:site_name"), 60),
      ...logos,
    ].filter(Boolean),
    lang: plain(tags.find((t) => t.name === "html")?.attribs.lang, 25),
    description:
      plain(meta("description"), 600) ||
      plain(meta("og:description"), 600) ||
      plain(identities[0]?.description, 600),
  };
}

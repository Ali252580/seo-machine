type Entry = { url: string; type: string };
export function draftLabel({ url, type }: Entry) {
  const path = decodeURI(new URL(url).pathname).replace(/^\/|\/$/g, "");
  if (!path) return "صفحهٔ اصلی";
  if (type === "AboutPage" && /^(about|about-us|درباره-ما)$/i.test(path))
    return "دربارهٔ ما";
  if (type === "ContactPage" && /^(contact|contact-us|تماس-با-ما)$/i.test(path))
    return "تماس با ما";
  if (path === "blog") return "وبلاگ";
  if (path === "services") return "خدمات";
  return path.replaceAll("-", " ");
}
function normalize(value: string) {
  return value
    .toLowerCase()
    .replaceAll("ي", "ی")
    .replaceAll("ك", "ک")
    .replace(/[\u064b-\u065f]/gu, "")
    .replace(/[-\s\u200c]+/gu, " ")
    .trim();
}
export function matchesDraft(page: Entry, search: string) {
  const needle = normalize(search);
  return (
    !needle ||
    normalize(
      draftLabel(page) + " " + decodeURI(page.url) + " " + page.type,
    ).includes(needle) ||
    page.url.toLowerCase().includes(search.trim().toLowerCase())
  );
}

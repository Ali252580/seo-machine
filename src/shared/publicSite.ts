const configured = import.meta.env.VITE_PUBLIC_SITE_ORIGIN;
export const origin = new URL(
  typeof configured === "string" && configured.trim()
    ? configured
    : "https://seo-machine-api-lyart.vercel.app",
).origin;
export const indexablePaths = [
  "/",
  "/privacy",
  "/pricing",
  "/docs",
  "/terms-and-conditions",
] as const;
export const previewBuild = import.meta.env.VITE_SITE_PREVIEW === "true";
export function pageHead(
  path: (typeof indexablePaths)[number] | "/sign-in" | "/sign-up",
  title: string,
  description: string,
) {
  const listed = indexablePaths.some((x) => x === path);
  return {
    meta: [
      { title },
      { name: "description", content: description },
      ...(!listed || previewBuild
        ? [{ name: "robots", content: "noindex, nofollow" }]
        : []),
    ],
    links: listed ? [{ rel: "canonical", href: origin + path }] : [],
  };
}
export function robots() {
  return (
    (previewBuild
      ? "User-agent: *\nDisallow: /"
      : "User-agent: *\nAllow: /\nDisallow: /api/\nDisallow: /p/\nDisallow: /admin/\nDisallow: /r/\nDisallow: /s/\nSitemap: " +
        origin +
        "/sitemap.xml") + "\n"
  );
}
export function sitemap() {
  return (
    '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' +
    (previewBuild
      ? ""
      : indexablePaths
          .map((path) => "<url><loc>" + origin + path + "</loc></url>")
          .join("")) +
    "</urlset>"
  );
}

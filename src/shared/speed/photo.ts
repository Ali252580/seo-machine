import type { Finding } from "./model";

// Resolve only sanitized, query-free public image paths on the tested host.
export function photoUrl(page: string, f: Finding) {
  if (
    !["image", "lazy"].includes(f.rule) ||
    !/\.(?:webp|avif|png|jpe?g|gif)$/i.test(f.resource) ||
    /[\\?#\s<>"]/.test(f.resource) ||
    f.resource.startsWith("//")
  )
    return null;
  try {
    const root = new URL(page);
    const url = new URL(f.resource, root);
    if (
      url.origin !== root.origin ||
      url.username ||
      url.password ||
      url.protocol !== "https:" ||
      url.port
    )
      return null;
    return url.href;
  } catch {
    return null;
  }
}
export function photoName(url: string) {
  const name = url.split("/").at(-1) ?? "";
  try {
    return decodeURIComponent(name);
  } catch {
    return name;
  }
}

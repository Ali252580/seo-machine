import { isCrawlableUrl } from "@/server/lib/audit/url-policy";
export function urlKey(url: string) {
  return url.replace(/%[0-9a-f]{2}/gi, (x) => x.toUpperCase());
}
export function publicUrl(raw: string, host?: string) {
  try {
    const u = new URL(raw);
    const path = decodeURIComponent(u.pathname);
    if (
      !isCrawlableUrl(raw) ||
      u.port ||
      u.username ||
      u.password ||
      u.search ||
      u.hash ||
      !u.hostname.includes(".") ||
      /^[\d.]+$/.test(u.hostname) ||
      u.hostname.endsWith(".") ||
      (host && host !== u.hostname) ||
      /[%\\?#@<>\p{Cc}]|(?:^|\/)(?:private|admin|wp-admin|wp-login|login|account|checkout|cart|panel|dashboard|user|members?|api|auth|reset|secret|token|preview|internal|\.)(?:[./_-]|$)|[a-z0-9_-]{40}/iu.test(
        path,
      )
    )
      return null;
    return u.href;
  } catch {
    return null;
  }
}
export function verified(domain: string, property: string) {
  const url = publicUrl(domain.includes("://") ? domain : "https://" + domain);
  if (!url) return null;
  const h = new URL(url).hostname;
  if (property.startsWith("sc-domain:")) {
    const suffix = property.slice(10).toLowerCase();
    return suffix.includes(".") && (h === suffix || h.endsWith("." + suffix))
      ? h
      : null;
  }
  const site = publicUrl(property, h);
  return site &&
    new URL(site).pathname === "/" &&
    new URL(site).protocol === new URL(url).protocol
    ? h
    : null;
}

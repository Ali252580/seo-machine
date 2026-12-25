import { PageName } from "./PageName";
import { ExternalLink } from "lucide-react";

export function formatUrlForDisplay(value: string): string {
  try {
    const url = new URL(value);
    const hash = url.hash.startsWith("#:~:") ? "" : url.hash;
    const cleaned = `${url.protocol}//${url.host}${url.pathname}${url.search}${hash}`;
    try {
      return decodeURI(cleaned);
    } catch {
      return cleaned;
    }
  } catch {
    return value;
  }
}

export { shortPageLabel } from "@/shared/pageNames";

export function resolveUrlHref(
  value: string | null | undefined,
  baseDomain?: string,
): string | null {
  if (!value) return null;
  if (/^[a-zA-Z][a-zA-Z\d+.-]*:/.test(value)) {
    return getSafeExternalUrl(value);
  }
  if (!baseDomain) return null;
  return getSafeExternalUrl(
    `https://${baseDomain}${value.startsWith("/") ? value : `/${value}`}`,
  );
}

export function ExternalUrlCell({
  value,
  label,
  wrap,
  baseDomain,
  className = "link link-primary inline-flex items-center gap-1",
  empty = "-",
}: {
  value: string | null | undefined;
  label?: string | null;
  baseDomain?: string;
  className?: string;
  wrap?: boolean;
  empty?: string;
}) {
  const href = resolveUrlHref(value, baseDomain);
  if (!value || !href) {
    return <span className="text-base-content/40">{empty}</span>;
  }

  return (
    <a
      className={className + " min-w-0 max-w-full align-middle"}
      href={href}
      target="_blank"
      rel="noreferrer"
      title={formatUrlForDisplay(href)}
    >
      <span className={wrap ? "min-w-0 wrap-anywhere" : "truncate"}>
        <PageName url={href} title={label === value ? null : label} />
      </span>
      <ExternalLink className="size-3 shrink-0" />
    </a>
  );
}

export function getSafeExternalUrl(value: string) {
  try {
    const parsed = new URL(value);
    return parsed.protocol === "http:" || parsed.protocol === "https:"
      ? parsed.toString()
      : null;
  } catch {
    return null;
  }
}

/** A research target may be a bare domain, a brand name, or a full page URL. */
export function TargetLabel({ value }: { value: string }) {
  return getSafeExternalUrl(value) ? (
    <ExternalUrlCell value={value} />
  ) : (
    <bdi>{value}</bdi>
  );
}

import { ExternalLink } from "lucide-react";

export function connectionSite(value: string) {
  if (value.startsWith("sc-domain:")) return value.slice(10);
  if (!/^https?:\/\//i.test(value)) return value;
  try {
    const url = new URL(value);
    return (
      url.host +
      (url.pathname === "/" ? "" : url.pathname) +
      url.search +
      url.hash
    );
  } catch {
    return value;
  }
}

export function ConnectionDetails({
  site,
  account,
  wordpress = false,
  propertyId,
}: {
  site: string;
  account?: string | null;
  wordpress?: boolean;
  propertyId?: string | null;
}) {
  const domain = connectionSite(site);
  const rows = [
    [
      wordpress
        ? "سایت"
        : propertyId
          ? "پراپرتی"
          : site.startsWith("sc-domain:")
            ? "دامنه"
            : "سایت",
      domain,
    ],
    ["شناسه", propertyId?.replace(/^properties\//, "")],
    [wordpress ? "نام کاربری" : "حساب گوگل", account],
  ] as const;
  return (
    <dl className="grid min-w-0 grid-cols-[auto_minmax(0,1fr)] items-baseline gap-x-5 gap-y-2 text-sm leading-6">
      {rows.map(([label, value], i) =>
        value ? (
          <div key={label} className="contents">
            <dt className="text-base-content/65">{label}</dt>
            <dd className="min-w-0 font-medium [overflow-wrap:anywhere]">
              {wordpress && i === 0 && /^https:\/\//i.test(site) ? (
                <a
                  href={site}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex max-w-full items-center gap-1 text-primary hover:underline"
                >
                  <bdi dir="ltr" className="min-w-0">
                    {value}
                  </bdi>
                  <ExternalLink aria-hidden className="size-3.5 shrink-0" />
                </a>
              ) : (
                <bdi dir="auto">{value}</bdi>
              )}
            </dd>
          </div>
        ) : null,
      )}
    </dl>
  );
}

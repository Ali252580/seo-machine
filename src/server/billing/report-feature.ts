import { sql, or, inArray } from "drizzle-orm";
import { billingUsage as u, billingPayments } from "@/db/schema";
import { labels } from "@/shared/billingLabels";

// Speed has its own price but uses the site's audit entitlement. Keep stored receipts unchanged.
export const serviceKey = () =>
  sql<string>`case when ${u.provider} in ('pagespeed','direct_speed') then 'speed' else ${u.feature} end`;
export const normalizeSearch = (s: string) =>
  s
    .trim()
    .toLowerCase()
    .replaceAll("ي", "ی")
    .replaceAll("ك", "ک")
    .replaceAll("‌", " ")
    .replace(/\s+/g, " ");
export function labelMatch(search: string, payment = false) {
  const term = normalizeSearch(search);
  const keys = Object.entries(labels)
    .filter(([, label]) => normalizeSearch(label).includes(term))
    .map(([id]) => id);
  if (payment)
    return keys.length
      ? inArray(sql<string>`${billingPayments.provider}`, keys)
      : undefined;
  const devices = ["موبایل", "دسکتاپ"].flatMap((label, i) =>
    label.includes(term) ? [i ? "desktop" : "mobile"] : [],
  );
  return or(
    keys.length ? inArray(serviceKey(), keys) : undefined,
    keys.length ? inArray(u.provider, keys) : undefined,
    devices.length ? inArray(u.device, devices) : undefined,
  );
}

/** Thousands separators for a count in server copy: "500,000". */
export const formatCount = (n: number) => n.toLocaleString("en-US");

export function formatPersianDate(
  value: Date | string | number,
  options: Intl.DateTimeFormatOptions = {},
): string {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return "—";

  return new Intl.DateTimeFormat("fa-IR-u-ca-persian", {
    timeZone: "Asia/Tehran",
    ...options,
  }).format(date);
}

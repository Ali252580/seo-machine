export type FinanceRange = {
  from: string;
  to: string;
  zone?: "UTC" | "Asia/Tehran";
};
export function financeBounds(range: FinanceRange) {
  const end = new Date(Date.parse(range.to) + 86400000)
    .toISOString()
    .slice(0, 10);
  if (range.zone !== "Asia/Tehran") return { from: range.from, to: end };
  const fmt = new Intl.DateTimeFormat("en-GB", {
    timeZone: range.zone,
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  });
  function start(day: string) {
    const [h, m] = fmt.format(new Date(day)).split(":").map(Number);
    return new Date(Date.parse(day) - (60 * h + m) * 60000).toISOString();
  }
  return { from: start(range.from), to: start(end) };
}
export function inFinanceRange(value: string | null, range: FinanceRange) {
  if (!value) return false;
  const bounds = financeBounds(range);
  const at = value.replace(" ", "T");
  return at >= bounds.from && at < bounds.to;
}

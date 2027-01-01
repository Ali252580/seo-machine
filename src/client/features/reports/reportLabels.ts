export function reportKind(skill: string | null) {
  return skill === "seo-final"
    ? "گزارش نهایی سئو"
    : skill === "search-performance"
      ? "عملکرد جست‌وجوی گوگل"
      : "سایر گزارش‌ها";
}
export function latestFinal<
  T extends { skill: string | null; createdAt: string },
>(reports: readonly T[]) {
  return reports.reduce<T | undefined>(
    (best, current) =>
      current.skill === "seo-final" &&
      (!best || Date.parse(current.createdAt) > Date.parse(best.createdAt))
        ? current
        : best,
    undefined,
  );
}

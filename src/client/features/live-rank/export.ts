import { buildCsv, downloadCsv } from "@/client/lib/csv";
import { type Run, comparable, delta } from "@/shared/liveRank";
import type { ComparePeriod } from "@/types/schemas/rank-tracking";
const day = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Tehran" });
export function sameDay(a: Run, b: Run, period: ComparePeriod) {
  return (
    comparable(a, b) &&
    day.format(
      Date.parse(a.snapshot!.observedAt) -
        Number.parseInt(period, 10) * 86400000,
    ) === day.format(Date.parse(b.snapshot!.observedAt))
  );
}
export function exportRows(runs: Run[], period: ComparePeriod) {
  const headers = [
    "عبارت",
    "هدف",
    "نوع",
    "کشور هدف",
    "شهر هدف",
    "دستگاه هدف",
    "زبان",
    "عمق",
    "کشور مشاهده",
    "شهر مشاهده",
    "دستگاه مشاهده",
    "زمان UTC",
    "تعداد",
    "پوشش",
    "رتبه",
    "قبلی",
    "تغییر " + period,
    "نشانی",
    "وضعیت",
    "منبع",
    "شاهد",
    "موقعیت",
    "تطابق‌ها",
    "نسخه",
  ];
  const rows = runs.flatMap((r, i) => {
    const t = r.target,
      x = r.snapshot;
    if (!x) return [];
    const prev = runs.slice(i + 1).find((p) => comparable(r, p));
    return [
      [
        t.query,
        t.target,
        t.mode,
        t.country,
        t.city,
        t.device,
        t.locale,
        t.depth,
        x.country,
        x.city,
        x.device,
        x.observedAt,
        x.count,
        x.complete ? "COMPLETE" : "PARTIAL",
        x.rank,
        prev?.snapshot?.rank,
        delta(
          r,
          runs.slice(i + 1).find((p) => sameDay(r, p, period)),
        ),
        x.url,
        x.state,
        x.source,
        x.evidence,
        x.locationVerification,
        JSON.stringify(x.hits),
        x.version,
      ],
    ];
  });
  downloadCsv("live-rank.csv", "\ufeff" + buildCsv(headers, rows));
}

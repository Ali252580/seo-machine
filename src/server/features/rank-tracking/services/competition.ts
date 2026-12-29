import { sort as sortCopy } from "remeda";
import {
  type OrganicHit,
  hostOf,
  readRankSnapshot,
} from "./competitionSnapshot";
import { rankTargetLabel } from "@/shared/keyword-locations";
import type { RankTrackingConfig } from "@/types/schemas/rank-tracking";

const monthFmt = new Intl.DateTimeFormat("fa-IR-u-ca-persian", {
  year: "numeric",
  month: "long",
  timeZone: "Asia/Tehran",
});
const dayFmt = new Intl.DateTimeFormat("en-US-u-ca-persian", {
  day: "numeric",
  timeZone: "Asia/Tehran",
});
const dayMs = 86400000;
export function monthPeriods(now = new Date(), offset = 0) {
  // Recent Iranian calendar months, anchored to midnight in Tehran (UTC+03:30).
  const shift = 210 * 60000;
  const start = (date: Date) =>
    new Date(
      (Math.floor((date.getTime() + shift) / dayMs) -
        Number(dayFmt.format(date)) +
        1) *
        dayMs -
        shift,
    );
  let current = start(now);
  let end = new Date(now.getTime() + 1);
  for (let i = 0; i < offset; i++) {
    end = current;
    current = start(new Date(end.getTime() - 1));
  }
  const previous = start(new Date(current.getTime() - 1));
  return {
    current,
    previous,
    end,
    month: monthFmt.format(current),
    priorMonth: monthFmt.format(previous),
  };
}

type Sample = {
  trackingKeywordId: string;
  keyword: string;
  device: "mobile" | "desktop";
  checkedAt: string;
  position: number | null;
  url: string | null;
  serpFeatures: string | null;
};
type Config = Pick<
  RankTrackingConfig,
  "domain" | "locationCode" | "locationName" | "languageCode" | "serpDepth"
>;
export function checkedTime(timestamp: string) {
  return new Date(
    timestamp.includes("T") ? timestamp : timestamp.replace(" ", "T") + "Z",
  );
}
export function queryKey(value: string) {
  return value
    .trim()
    .toLowerCase()
    .replace(/ي/g, "ی")
    .replace(/ك/g, "ک")
    .replace(/[\s\u200c]+/g, " ");
}
function rivalSignals(hit?: OrganicHit, old?: OrganicHit) {
  const changedUrl = !!hit && !!old && hit.url !== old.url;
  const changedTitle =
    !!hit?.title && !!old?.title && !changedUrl && hit.title !== old.title;
  const signals: string[] = [];
  if (
    !changedUrl &&
    hit?.contentHash &&
    old?.contentHash &&
    hit.contentHash !== old.contentHash
  )
    signals.push(
      "بخشی از متن قابل‌خواندن صفحهٔ رقیب تغییر کرده است. تغییر متن پویا هم ممکن است و اثر آن بر رتبه قطعی نیست.",
    );
  if (changedUrl)
    signals.push(
      "صفحهٔ رتبه‌گرفتهٔ رقیب عوض شده است. هدف دو صفحه را مقایسه کنید.",
    );
  if (changedTitle)
    signals.push(
      "عنوان نمایش‌داده‌شده در گوگل تغییر کرده است. گوگل گاهی عنوان را بازنویسی می‌کند.",
    );
  return signals;
}
export function compareCompetition(
  config: Config,
  domains: string[],
  samples: Sample[],
  periods: ReturnType<typeof monthPeriods>,
) {
  const targets = [...new Set(domains.map(hostOf))].filter(
    (d) => d && d !== hostOf(config.domain),
  );
  const groups = new Map<string, { now?: Sample; before?: Sample }>();
  for (const sample of samples) {
    const checked = checkedTime(sample.checkedAt);
    if (
      !Number.isFinite(+checked) ||
      checked < periods.previous ||
      checked >= periods.end
    )
      continue;
    const key = sample.trackingKeywordId + "/" + sample.device;
    const bucket = groups.get(key) ?? {};
    const period = checked >= periods.current ? "now" : "before";
    if (!bucket[period] || bucket[period].checkedAt < sample.checkedAt)
      bucket[period] = sample;
    groups.set(key, bucket);
  }
  function parse(sample: Sample | undefined) {
    if (!sample) return null;
    const snap = readRankSnapshot(sample.serpFeatures, config);
    if (!snap) return null;
    const winners = new Map<string, (typeof snap.hits)[number]>();
    for (const hit of snap.hits) {
      if (!/^https?:\/\//i.test(hit.url)) continue;
      const host = hostOf(hit.url);
      for (const target of targets) {
        if (
          (host === target || host.endsWith("." + target)) &&
          (winners.get(target)?.position ?? Infinity) > hit.position
        )
          winners.set(target, hit);
      }
    }
    return { source: snap.source, winners };
  }
  return sortCopy(
    [...groups.values()].flatMap(({ now, before }) => {
      if (!now) return [];
      const current = parse(now);
      if (!current) return [];
      const previous = parse(before);
      const same = previous?.source === current.source;
      return targets.flatMap((domain) => {
        const hit = current.winners.get(domain);
        const old = same ? previous?.winners.get(domain) : undefined;
        if (!hit && !old) return [];
        const own = now.position;
        const priorOwn = same ? (before?.position ?? null) : null;
        const ahead = !!hit && (own === null || hit.position < own);
        const overtook =
          ahead && !!old && priorOwn !== null && priorOwn < old.position;
        const signals = rivalSignals(hit, old);
        if (now.url && same && before?.url && now.url !== before.url)
          signals.push(
            "صفحهٔ خودتان تغییر کرده است. هم‌پوشانی صفحات را بررسی کنید.",
          );
        if (priorOwn !== null && own !== null && own > priorOwn)
          signals.push(
            "رتبهٔ شما " +
              (own - priorOwn).toLocaleString("fa-IR") +
              " پله افت کرده است.",
          );
        if (hit && old && hit.position < old.position)
          signals.push(
            "رقیب " +
              (old.position - hit.position).toLocaleString("fa-IR") +
              " پله رشد کرده است.",
          );
        return [
          {
            keyword: now.keyword,
            device: now.device,
            location: rankTargetLabel(config),
            domain,
            source: current.source,
            own,
            priorOwn,
            ownUrl: now.url,
            hit: hit ?? null,
            old: old ?? null,
            checkedAt: checkedTime(now.checkedAt).toISOString(),
            priorAt:
              same && before
                ? checkedTime(before.checkedAt).toISOString()
                : null,
            ahead,
            overtook,
            signals,
          },
        ];
      });
    }),
    (a, b) =>
      Number(b.overtook) - Number(a.overtook) ||
      Number(b.ahead) - Number(a.ahead) ||
      (a.hit?.position ?? 999) - (b.hit?.position ?? 999),
  );
}
export type CompetitionRow = ReturnType<typeof compareCompetition>[number];

const rank = (n?: number | null) => n?.toLocaleString("fa-IR") ?? "—";
export function summarizeRival(row: CompetitionRow) {
  return [
    row.keyword,
    row.device === "mobile" ? "موبایل" : "دسکتاپ",
    row.location,
    "ما " + rank(row.priorOwn) + " ← " + rank(row.own),
    row.domain +
      " " +
      rank(row.old?.position) +
      " ← " +
      rank(row.hit?.position),
    row.overtook ? "رقیب جلو افتاد" : row.ahead ? "رقیب بالاتر است" : "",
    ...row.signals,
    row.hit?.title,
  ]
    .filter(Boolean)
    .join(" · ");
}

import { z } from "zod";
import { reference, planSchema, type Plan } from "./editorial";
import type { Article, LiveInput, critique } from "./liveWriting";
export const savedStudy = z.object({
  research: planSchema.shape.research.unwrap(),
  sources: z.array(reference),
  credits: z.number(),
});
export type Study = z.infer<typeof savedStudy>;
export const labels = {
  verified: "متن خوانده شد",
  partial: "پوشش ناقص",
  unavailable: "بدون متن معتبر",
  conflicting: "تعارض شواهد",
  stale: "نیازمند بازخوانی",
};
const words = (s: string) =>
  s
    .replaceAll("ي", "ی")
    .replaceAll("ك", "ک")
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/gu)
    .filter(
      (x) =>
        x.length > 2 &&
        !/^(چگونه|درباره|برای|چرا|چیست|زمانی|کدام|برای|شود|های|the|and|when)$/.test(
          x,
        ),
    );
export function coverage(
  questions: string[],
  sources: LiveInput["sources"],
  now = Date.now(),
) {
  const fresh = sources.filter(
    (s) =>
      s.proof &&
      now >= Date.parse(s.proof.at) &&
      now - Date.parse(s.proof.at) < 30 * 86400000,
  );
  const domains = new Set(
    fresh.map((s) => new URL(s.url).hostname.replace(/^www\./, "")),
  );
  const terms = new Set(fresh.flatMap((s) => words(s.note)));
  const gaps = questions.filter((q) => !words(q).some((w) => terms.has(w)));
  const stale = sources.some((s) => s.proof && !fresh.includes(s));
  const state = (
    !fresh.length
      ? stale
        ? "stale"
        : "unavailable"
      : domains.size < 3 || gaps.length
        ? "partial"
        : "verified"
  ) as Study["research"]["state"];
  return { state, gaps };
}
export function questionsFor(
  topic: string,
  rows: Plan["outline"],
  demand: string[],
) {
  return [
    ...new Set([
      topic,
      ...demand
        .filter((x) => words(x).some((w) => words(topic).includes(w)))
        .slice(0, 2),
      ...rows
        .filter((r) => !["cta", "faq"].includes(r.format))
        .map((r) => r.heading),
      topic +
        (/\p{Script=Arabic}/u.test(topic)
          ? " — راهنمای رسمی"
          : " — primary documentation"),
      topic +
        (/\p{Script=Arabic}/u.test(topic)
          ? " — موارد استثنا و شواهد متناقض"
          : " — exceptions and conflicting evidence"),
    ]),
  ]
    .filter((s) => s.trim())
    .slice(0, 12)
    .map((q) => q.slice(0, 230));
}
export function claimLedger(
  draft: Article,
  sources: LiveInput["sources"],
  findings: z.infer<typeof critique>["findings"],
  now = Date.now(),
) {
  return draft.blocks.flatMap((b) =>
    b.text
      .trim()
      .split("\n")
      .flatMap((line, i) => {
        if ((i === 0 && b.id !== "B1") || !line.trim() || /[?؟]$/.test(line))
          return [];
        const evidence = b.claimIds.flatMap((id) => {
          const s = sources[Number(id.slice(1)) - 1];
          return s?.proof
            ? [
                {
                  id,
                  url: s.url,
                  at: s.proof.at,
                  scope: s.scope,
                  excerpt: s.note,
                  stale: now - Date.parse(s.proof.at) > 30 * 86400000,
                },
              ]
            : [];
        });
        const issues = findings.filter(
          (f) => f.block === b.id && line.includes(f.quote),
        );
        const conflicts = issues.filter((f) =>
          /conflict|contradict|تعارض|تناقض/i.test(f.rule + " " + f.reason),
        );
        const status: keyof typeof labels = conflicts.length
          ? "conflicting"
          : !evidence.length
            ? "unavailable"
            : evidence.some((s) => s.stale)
              ? "stale"
              : "partial";
        return [
          {
            id: b.id + "." + (i + 1),
            summary: line.slice(0, 225),
            evidence,
            status,
            conflicts: conflicts.map((f) => f.reason),
            reviewedBy: "mechanical",
            confidence: "unknown",
          },
        ];
      }),
  );
}

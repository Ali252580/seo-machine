import { z } from "zod";
import { type Article, claimCheck } from "@/shared/liveWriting";
import type { writingChecks } from "@/shared/writingChecks";
import type { prepare } from "./contract";

export function collectReview({
  role,
  raw,
  draft,
  excerpts,
  claims,
  ledger,
  findings,
}: {
  role: "research" | "claims" | "seo";
  raw: unknown;
  draft: Article;
  excerpts: Record<string, { block: string; line: string }>;
  claims: ReturnType<typeof prepare>["evidence"]["claims"];
  ledger: z.infer<typeof claimCheck>[];
  findings: ReturnType<typeof writingChecks>;
}) {
  const coordinates = (key: string, ids: string[]) => {
    const loc = Object.hasOwn(excerpts, key) ? excerpts[key] : undefined;
    if (!loc || ids.some((id) => !claims.some((c) => c.id === id)))
      throw Error("schema");
    return {
      block: loc.block,
      quote: loc.line.slice(0, 100),
      reviewer: role,
    };
  };
  if (role === "claims") {
    const { checks } = z
      .object({ checks: z.array(claimCheck).min(1) })
      .parse(raw);
    const seen = new Set<string>();
    for (const item of checks) {
      if (seen.has(item.quote) || !item.reason.trim()) throw Error("schema");
      seen.add(item.quote);
      const span = coordinates(item.quote, item.evidenceIds);
      const linked = draft.blocks.find((b) => b.id === span.block);
      const supported =
        item.evidenceIds.length &&
        item.evidenceIds.every(
          (id) =>
            linked?.claimIds.includes(id) &&
            claims.some((c) => c.id === id && c.status === "read"),
        );
      const status =
        item.status === "verified" && !supported ? "unavailable" : item.status;
      ledger.push({ ...item, status });
      if (status !== "verified")
        findings.push({
          ...span,
          evidenceIds: item.evidenceIds,
          suggestedPatch: item.suggestedPatch,
          reason: item.reason,
          rule: "claim-" + status,
          severity: status === "partial" ? "warn" : "block",
        });
    }
    for (const block of draft.blocks) {
      const missing = block.claimIds.filter(
        (id) =>
          !checks.some(
            (item) =>
              excerpts[item.quote]?.block === block.id &&
              item.evidenceIds.includes(id),
          ),
      );
      if (missing.length)
        findings.push({
          block: block.id,
          quote: block.text.slice(0, 100),
          reviewer: role,
          rule: "claim-missing",
          severity: "warn",
          evidenceIds: missing,
          reason: "ارزیابی بعضی از ارجاع‌های این بخش کامل نیست.",
          suggestedPatch:
            "ادعا را با متن منبع مقایسه کنید یا ارجاع بی‌ارتباط را بردارید.",
        });
    }
  } else {
    const issues = z
      .object({
        findings: z.array(
          z.object({
            quote: z.string(),
            rule: z.string(),
            reason: z.string().min(1),
            suggestedPatch: z.string(),
            evidenceIds: z.array(z.string()),
            severity: z.enum(["warn", "block"]),
          }),
        ),
      })
      .parse(raw);
    for (const item of issues.findings)
      findings.push({
        ...item,
        ...coordinates(item.quote, item.evidenceIds),
        rule: role + "-" + item.rule,
      });
  }
}

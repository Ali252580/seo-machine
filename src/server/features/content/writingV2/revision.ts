import { sortBy, findLast } from "remeda";
import { languageOf } from "@/shared/articleOptions";
import {
  articleGoals,
  sectionBudget,
  articleSize,
} from "@/shared/articleStructure";
import { countWords } from "@/shared/articleDraft";
import { z } from "zod";
import {
  grade,
  type Article,
  type LiveInput,
  type critique,
  type assessment,
} from "@/shared/liveWriting";
import {
  polishLine,
  shorterParagraphs,
  usableTable,
} from "@/shared/editorialText";
import { cleanWriterHeadings } from "./cleanWriterHeadings";
import { checkDraft } from "./contract";

export const revisionSchema = z.strictObject({
  edits: z.array(z.strictObject({ id: z.string(), text: z.string() })),
});
export const editInstructions =
  "You are the copy editor. Return only edits for the target IDs. Use the supplied article and verified claims, never invent a fact, number, guarantee, quote or link. Each edit replaces the full block text, including its exact approved heading on the first line except for B1 and meta. Never print IDs. Preserve safety qualifications and the distinction between possibility and certainty. If evidence is insufficient, omit the unsupported detail. Answer the reader in natural, idiomatic language. For Persian articles rewrite relevant foreign evidence entirely in Persian; remove all quotes from sources and editorial commentary. Give the decision or distinction first in under 50 words. Break up dense prose. Use a concrete, clearly hypothetical example instead of placeholders. In comparisons, use a compact pipe table with matching criteria, no separator, then an actionable example and a decision rule for conflicting priorities instead of repeating rows. Troubleshooting must distinguish observations, possible causes and when to seek expert help. If a message is requested, supply a complete realistic sample, no brackets. Meta is a concise useful search description about this exact topic. Never introduce any procedures, numbers or claims not present in the original. Preserve all approved headings and all evidence associations. Return no edits if you cannot fix a target safely.";

type Audit = {
  draft: Article;
  findings: z.infer<typeof critique>["findings"];
  reviews: z.infer<typeof assessment>[];
  uncertain: boolean;
  reviewCost: boolean;
};
type Target = { id: string; reasons: string[] };

function cleanBlock(text: string, fa: boolean, heading?: string) {
  const parts = text
    .trim()
    .split(/\r?\n/)
    .map((x) => x.trim())
    .filter(Boolean);
  const lines: string[] = [];
  if (heading && parts.length > 1) {
    const h = parts.shift()!;
    lines.push(h.replace(/^#{1,3}\s+/, "") === heading ? heading : h);
  }
  for (const raw of parts) {
    const line = polishLine(raw, fa);
    if (line.startsWith("|")) {
      if (
        /^\|(?:\s*:?-{3,}:?\s*\|){2,}$/.test(line) &&
        lines.at(-1)?.startsWith("|")
      )
        continue;
      lines.push(line);
      continue;
    }
    for (const p of shorterParagraphs(line)) {
      if (p.length >= 30 && lines.at(-1) === p) continue;
      lines.push(p);
    }
  }
  return lines.join("\n");
}
export function formatArticle(generated: Article, input: LiveInput): Article {
  const draft = cleanWriterHeadings(generated, input.plan);
  const fa = languageOf(input.plan).startsWith("fa");
  return {
    ...draft,
    title: input.title,
    meta: polishLine(draft.meta, fa),
    blocks: draft.blocks.map((b) => {
      const item = input.plan?.outline.find((o) => o.id === b.id);
      if (item?.format === "cta" && !item.locked) {
        const lines = b.text
          .trim()
          .split(/\n+/)
          .map((s) => polishLine(s, fa))
          .filter(Boolean);
        if (lines[0] === item.heading) lines.shift();
        if (input.plan?.settings?.cta === "custom" && lines.length)
          lines[1] = input.plan.settings.custom;
        const links =
          input.plan?.settings?.links === "off" ? [] : b.links.slice(0, 1);
        return {
          ...b,
          text: lines.slice(0, links.length ? 3 : 2).join("\n"),
          links,
        };
      }
      return item?.locked
        ? b
        : {
            ...b,
            links: input.plan?.settings?.links === "off" ? [] : b.links,
            text: cleanBlock(b.text, fa, item?.heading),
          };
    }),
  };
}
export function delta(before: Article, after: Article) {
  return [
    ...(before.title !== after.title ? ["title"] : []),
    ...(before.meta !== after.meta ? ["meta"] : []),
    ...after.blocks
      .filter((b, i) => before.blocks[i]?.text !== b.text)
      .map((b) => b.id),
  ];
}
export function revisionTargets(input: LiveInput, audit: Audit): Target[] {
  if (
    !input.plan ||
    audit.uncertain ||
    audit.reviewCost ||
    !audit.reviews.length
  )
    return [];
  const editable = new Set([
    "B1",
    "meta",
    ...input.plan.outline.filter((o) => !o.locked).map((o) => o.id),
  ]);
  const table = input.plan.outline.find((o) => o.format === "table");
  const todo = new Map<string, Set<string>>();
  function add(id: string, reason: string) {
    if (!editable.has(id)) return;
    const list = todo.get(id) ?? new Set<string>();
    list.add(reason.slice(0, 280));
    todo.set(id, list);
  }
  for (const f of audit.findings) {
    if (
      ["limited", "expert", "citation", "outline", "evidence"].includes(f.rule)
    )
      continue;
    if (f.rule === "word-count" && input.plan.kind) {
      const goal = articleGoals(
        input.plan.kind,
        input.plan.intent,
        input.plan.settings,
      );
      const weights: Record<string, number> = sectionBudget(
        input.plan.outline,
        goal.targetWords,
        input.plan.settings,
      );
      let needed = goal.targetWords - articleSize(audit.draft);
      const candidates = sortBy(
        audit.draft.blocks.flatMap((b) => {
          const row = input.plan?.outline.find((r) => r.id === b.id);
          if (
            !row ||
            row.locked ||
            row.format === "cta" ||
            row.format === "faq"
          )
            return [];
          const gap = weights[b.id] - countWords(b.text);
          return gap * needed > 0 ? [{ id: b.id, gap }] : [];
        }),
        (b) => -Math.abs(b.gap),
      );
      for (const { id, gap } of candidates) {
        const difference =
          Math.sign(needed) * Math.min(Math.abs(needed), Math.abs(gap));
        add(
          id,
          f.reason +
            " Word change: " +
            difference +
            ". Preserve evidence and useful detail.",
        );
        needed -= difference;
        if (!needed) break;
      }
      continue;
    }
    const id =
      f.rule === "table" && table
        ? table.id
        : f.rule === "decision"
          ? findLast(
              input.plan.outline,
              (r) => !r.locked && r.format === "paragraph",
            )?.id
          : f.rule === "topic"
            ? "B1"
            : f.block;
    if (id) add(id, f.reason);
  }
  for (const review of audit.reviews) {
    for (const r of review.ratings)
      if (
        Number(r.score) < 4 ||
        (grade(review.ratings) < 90 && Number(r.score) < 5)
      )
        add(r.block, r.reason);
  }
  return [...todo].map(([id, list]) => ({
    id,
    reasons: [...list].slice(0, 5),
  }));
}

const numbers = (s: string) => s.match(/\p{N}+(?:[.,٫٬/]\p{N}+)*/gu) ?? [];
function validReplacement(before: string, after: string) {
  if (
    !after ||
    after.length > 10000 ||
    /[<>]|https?:\/\/|www\.|\{\{|\bTODO\b/i.test(after)
  )
    return false;
  const prior = new Set(numbers(before));
  return numbers(after).every((n) => prior.has(n));
}
export function applyRevision(
  input: LiveInput,
  draft: Article,
  targets: Target[],
  value: unknown,
) {
  const result = revisionSchema.safeParse(value);
  if (!result.success || !result.data.edits.length) return;
  const candidate = structuredClone(draft);
  const valid = new Set(targets.map((t) => t.id));
  for (const edit of result.data.edits) {
    if (!valid.delete(edit.id)) return;
    const replacement = edit.text.trim();
    if (edit.id === "meta") {
      if (
        !validReplacement(draft.meta, replacement) ||
        /[\r\n]/.test(replacement) ||
        replacement.length < 25 ||
        replacement.length > 165
      )
        return;
      candidate.meta = replacement;
      continue;
    }
    const block = candidate.blocks.find((b) => b.id === edit.id);
    const row = input.plan?.outline.find((o) => o.id === edit.id);
    if (!block || row?.locked || !validReplacement(block.text, replacement))
      return;
    if (
      row &&
      row.format !== "cta" &&
      replacement.split(/\r?\n/)[0] !== row.heading
    )
      return;
    if (
      (row?.format === "table" || /^\|/m.test(block.text)) &&
      !usableTable(replacement)
    )
      return;
    block.text = replacement;
  }
  const next = formatArticle(candidate, input);
  if (!delta(draft, next).length) return;
  checkDraft(next, input);
  return next;
}

function countIssues(a: Audit) {
  return a.findings.filter((f) => f.rule !== "expert" && f.rule !== "limited")
    .length;
}
export function approveRevision(first: Audit, second: Audit) {
  if (
    second.uncertain ||
    second.findings.some(
      (f) =>
        ["faq", "cta", "word-count"].includes(f.rule) &&
        !first.findings.some((v) => v.rule === f.rule),
    ) ||
    second.reviewCost ||
    !second.reviews.length ||
    second.reviews.length < first.reviews.length
  )
    return false;
  if (
    second.findings.some((f) => f.severity === "block" && f.rule !== "expert")
  )
    return false;
  if (
    first.findings.some((f) => f.rule === "expert") &&
    !second.findings.some((f) => f.rule === "expert")
  )
    return false;
  const before = first.reviews[0],
    after = second.reviews[0];
  if (
    !before ||
    !after ||
    second.reviews.some((r) => r.verdict === "block" || r.ratings.length !== 6)
  )
    return false;
  for (const [i, r] of first.reviews.entries()) {
    const current = second.reviews[i];
    if (grade(current.ratings) < grade(r.ratings)) return false;
    for (const axis of ["صحت", "هدف"] as const) {
      if (
        Number(current.ratings.find((v) => v.axis === axis)?.score) <
        Number(r.ratings.find((v) => v.axis === axis)?.score)
      )
        return false;
    }
  }
  const prev = countIssues(first),
    next = countIssues(second);
  return (
    next <= prev &&
    (next < prev || grade(after.ratings) > grade(before.ratings))
  );
}

import { collectReview } from "./evidenceReview";
import { z } from "zod";
import { writingChecks } from "@/shared/writingChecks";
import {
  article,
  type claimCheck,
  assessment,
  axes,
  grade,
  type Article,
  type LiveInput,
} from "@/shared/liveWriting";
import { guidance } from "../../sam/writing-skills/editorial";
import { reviewGate } from "@/shared/editorial";
import { invoke, type Receipt } from "./provider";
export type { Receipt } from "./provider";
import { prepare, mergePatch, checkDraft, type ProjectFacts } from "./contract";
export { mergePatch } from "./contract";
import {
  approveRevision,
  applyRevision,
  revisionTargets,
  formatArticle,
  delta,
} from "./revision";
import type { AutoEdit } from "@/shared/liveWriting";
export async function compose(
  input: LiveInput,
  key: string,
  receipts: Receipt[],
  checkpoint?: (phase: string, draft?: Article) => Promise<boolean>,
  hooks?:
    | ((receipt: Receipt) => Promise<void>)
    | {
        persist: (receipt: Receipt) => Promise<void>;
        skills: string;
        project: ProjectFacts;
      },
): Promise<Awaited<ReturnType<typeof assess>> & { automation?: AutoEdit }> {
  const {
    persist,
    skills = guidance,
    project,
  } = typeof hooks === "function"
    ? { persist: hooks, project: undefined, skills: guidance }
    : (hooks ?? {});
  const { evidence, target } = prepare(input, project);
  if (
    checkpoint &&
    !(await checkpoint(input.mode === "quick" ? "reading" : "writing"))
  )
    throw Error("cancelled");
  const generated =
    input.mode === "quick" && input.existing
      ? input.existing
      : article.parse(
          await invoke(
            "write",
            target
              ? {
                  title: input.title,
                  locale: evidence.locale,
                  intent: evidence.intent,
                  target,
                  claims: evidence.claims.filter((c) =>
                    target.claimIds.includes(c.id),
                  ),
                  editorNote: input.revisionNote,
                }
              : evidence,
            key,
            receipts,
            {
              persist,
              skills,
              longWords: target ? 0 : evidence.range?.targetWords,
            },
          ),
        );
  const full =
    !!input.plan && !target && input.mode !== "quick" && input.mode !== "patch";
  const draft = target
    ? mergePatch(input, generated)
    : full
      ? formatArticle(generated, input)
      : generated;
  const ctx = { input, key, receipts, persist, checkpoint, skills, evidence };
  const first = await assess(ctx, draft, false);
  if (!full) return first;
  const finish = (base: typeof first, status: AutoEdit["status"]) => {
    const changed = delta(generated, base.draft);
    const automation: AutoEdit = {
      status,
      changed,
      ...(changed.length ? { before: generated } : {}),
    };
    return { ...base, automation };
  };
  const targets = revisionTargets(input, first);
  if (!targets.length) return finish(first, "checked");
  let calling = false;
  try {
    if (checkpoint && !(await checkpoint("edit")))
      return finish(first, "retained");
    calling = true;
    const edits = await invoke(
      "edit",
      { evidence, draft, targets },
      key,
      receipts,
      {
        persist,
        skills,
        // Keep room for the independent follow-up review. Each provider call also checks its own bound.
        reserve: 0.042,
      },
    );
    calling = false;
    const candidate = applyRevision(input, draft, targets, edits);
    if (!candidate) return finish(first, "retained");
    const second = await assess(ctx, candidate, true, first.reviews.length > 1);
    if (!approveRevision(first, second))
      return finish(
        { ...first, reviewCost: second.reviewCost || first.reviewCost },
        "retained",
      );
    return finish(second, "improved");
  } catch (error) {
    return finish(
      {
        ...first,
        reviewCost: first.reviewCost || (calling && unknownCost(error)),
      },
      error instanceof Error && error.message === "cap" ? "budget" : "retained",
    );
  }
}
function unknownCost(error: unknown) {
  return (
    !(error instanceof z.ZodError) &&
    !(
      error instanceof Error &&
      /^(http(400|401|403|404|429)|cap|route|schema|incomplete)$/.test(
        error.message,
      )
    )
  );
}
type Context = {
  input: LiveInput;
  key: string;
  receipts: Receipt[];
  persist?: (r: Receipt) => Promise<void>;
  checkpoint?: (phase: string, draft?: Article) => Promise<boolean>;
  skills: string;
  evidence: ReturnType<typeof prepare>["evidence"];
};
async function assess(
  { input, key, receipts, persist, checkpoint, skills, evidence }: Context,
  draft: Article,
  verify: boolean,
  forceSpecialist = false,
) {
  const claims = evidence.claims;
  const findings = writingChecks(draft, input);
  const ledger: z.infer<typeof claimCheck>[] = [];
  const panel =
    !!input.plan?.research &&
    input.plan.settings?.research === "deep" &&
    input.mode !== "quick";
  const reviews: z.infer<typeof assessment>[] = [];
  let uncertain = false,
    reviewCost = false,
    calling = false;
  let hard = false;
  try {
    checkDraft(draft, input);
    if (
      input.mode === "patch" &&
      input.existing &&
      (draft.title !== input.title ||
        draft.blocks.map((b) => b.id).join() !==
          input.existing.blocks.map((b) => b.id).join())
    )
      throw Error("invalid patch");
    const excerpts = Object.fromEntries(
      [
        ["title", draft.title],
        ["meta", draft.meta],
        ...draft.blocks.map((b) => [b.id, b.text]),
      ].flatMap(([block, body]) =>
        body
          .split("\n")
          .filter(Boolean)
          .map(
            (line, i) =>
              [block + "." + String(i + 1), { block, line }] as const,
          ),
      ),
    );
    const stages = panel
      ? (["research", "claims", "critic", "seo", "specialist"] as const)
      : (["critic", "specialist"] as const);
    for (const role of stages) {
      if (
        role === "specialist" &&
        (input.mode !== "deep" ||
          !input.deepOptIn ||
          hard ||
          (!forceSpecialist &&
            !findings.length &&
            grade(reviews[0].ratings) >= 90))
      )
        break;
      const stage = verify && role === "critic" ? "verify" : role;
      if (checkpoint && !(await checkpoint(stage, verify ? undefined : draft)))
        throw Error("cancelled");
      calling = true;
      const raw = await invoke(
        stage,
        {
          evidence,
          draft: {
            title: draft.title,
            meta: draft.meta,
            blocks: draft.blocks.map((b) => ({
              id: b.id,
              claimIds: b.claimIds,
              links: b.links,
            })),
          },
          excerpts,
        },
        key,
        receipts,
        {
          persist,
          skills,
          refs: Object.keys(excerpts),
          highReview: input.mode === "quick",
        },
      );
      calling = false;
      if (role === "claims" || role === "research" || role === "seo") {
        collectReview({ role, raw, draft, excerpts, claims, ledger, findings });
        continue;
      }
      const review = assessment.parse(raw);
      const matches = (f: { block: string; quote: string; reason: string }) => {
        const ref = Object.hasOwn(excerpts, f.quote)
          ? excerpts[f.quote]
          : undefined;
        if (ref && ref.block === f.block) f.quote = ref.line.slice(0, 100);
        const text =
          f.block === "title"
            ? draft.title
            : f.block === "meta"
              ? draft.meta
              : draft.blocks.find((b) => b.id === f.block)?.text;
        return !!(f.reason.trim() && f.quote.trim() && text?.includes(f.quote));
      };
      const valid = review.findings.filter(matches);
      const ratings = review.ratings.filter(matches);
      if (
        valid.length !== review.findings.length ||
        ratings.length !== axes.length ||
        review.ratings.length !== axes.length ||
        new Set(ratings.map((r) => r.axis)).size !== axes.length ||
        (review.verdict !== "pass" && !valid.length)
      )
        uncertain = true;
      hard =
        hard ||
        review.verdict === "block" ||
        review.findings.some((f) => f.severity === "block");
      reviews.push({ ...review, findings: valid, ratings });
      findings.push(...valid);
    }
  } catch (error) {
    reviewCost = calling && unknownCost(error);
    uncertain = true;
  }
  return conclude();
  function conclude() {
    const blocked =
      hard ||
      uncertain ||
      findings.some((f) => f.severity === "block" && f.rule !== "expert");
    const revise =
      findings.some((f) => f.rule !== "expert") ||
      reviews.some(
        (r) =>
          r.verdict !== "pass" ||
          grade(r.ratings) < 90 ||
          r.ratings.some((a) => Number(a.score) < 4),
      );
    const verdict = blocked ? "block" : revise ? "revise" : "pass";
    const gate = reviewGate(
      verdict,
      false,
      !input.plan ||
        input.plan.settings?.research === "limited" ||
        (panel && input.plan.research?.state !== "verified") ||
        claims.filter((c) => c.status === "read").length < 3,
      findings.some((f) => f.rule === "expert"),
    );
    return {
      draft,
      ledger,
      gate,
      findings,
      uncertain,
      reviewCost,
      reviews,
      verdict:
        blocked || findings.some((f) => f.rule === "expert")
          ? "block"
          : revise
            ? "revise"
            : "pass",
    } as const;
  }
}

import { languageOf } from "@/shared/articleOptions";
import { articleGoals, sectionBudget } from "@/shared/articleStructure";
import { voiceStyle, inferIntent } from "@/shared/editorial";
import type { Article, LiveInput } from "@/shared/liveWriting";
export type ProjectFacts = {
  market: number;
  facts: { key: string; content: string; revision: string }[];
};
export function checkDraft(draft: Article, input: LiveInput) {
  const ids = new Set(draft.blocks.map((b) => b.id));
  if (
    draft.title !== input.title ||
    !draft.meta.trim() ||
    !draft.blocks.length ||
    ids.size !== draft.blocks.length ||
    draft.blocks.some(
      (b, i) =>
        !/^B[1-9]\d?$/.test(b.id) ||
        !b.text.trim() ||
        (i && !b.text.includes("\n")) ||
        b.links.some(
          (id) =>
            !/^L[1-8]$/.test(id) || !input.plan?.links[Number(id.slice(1)) - 1],
        ) ||
        b.claimIds.some(
          (id) =>
            !/^c[1-8]$/.test(id) || !input.sources[Number(id.slice(1)) - 1],
        ),
    )
  )
    throw Error("schema");
}
export function mergePatch(input: LiveInput, patch: Article) {
  const { existing, target } = input;
  if (!existing || !target) throw Error("schema");
  const old = existing.blocks.find((b) => b.id === target.block),
    next = patch.blocks[0];
  if (
    !old ||
    !next ||
    next.id !== old.id ||
    patch.blocks.length !== 1 ||
    patch.title !== existing.title ||
    patch.meta !== existing.meta ||
    !next.text.trim() ||
    (!target.section && /[\r\n]/.test(next.text)) ||
    next.text.length > 16000 ||
    /[<>]|https?:\/\/|www\./i.test(next.text) ||
    (target.section &&
      (target.line !== 0 ||
        (old.id !== "B1" &&
          next.text.split("\n")[0] !== old.text.split("\n")[0]))) ||
    JSON.stringify(old.claimIds) !== JSON.stringify(next.claimIds) ||
    JSON.stringify(old.links) !== JSON.stringify(next.links)
  )
    throw Error("schema");
  const lines = old.text.split("\n");
  if (
    !lines[target.line] ||
    input.plan?.outline.find((o) => o.id === old.id)?.locked
  )
    throw Error("schema");
  if (target.section) lines.splice(0, lines.length, next.text.trim());
  else lines[target.line] = next.text.trim();
  return {
    ...existing,
    blocks: existing.blocks.map((b) =>
      b === old ? { ...old, text: lines.join("\n") } : b,
    ),
  };
}
export function prepare(input: LiveInput, project?: ProjectFacts) {
  const { voice = [], links = [], ...plan } = input.plan ?? {};
  const claims = input.sources.map((s, i) => ({
    id: "c" + (i + 1),
    origin: new URL(s.url).hostname,
    userReportedScope: s.scope || "unknown",
    excerpt: s.note,
    language: s.language,
    checkedAt: s.proof?.at,
    status: s.proof ? "read" : "unverified",
  }));
  const range = input.plan?.kind
    ? articleGoals(input.plan.kind, input.plan.intent, input.plan.settings)
    : undefined;
  const evidence = {
    title: input.title,
    keyword: input.keyword,
    brief: input.brief,
    intent: input.plan?.intent ?? inferIntent(input.title),
    ...plan,
    locale: languageOf(input.plan),
    range,
    estimatedWords:
      range && input.plan
        ? sectionBudget(
            input.plan.outline,
            range.targetWords,
            input.plan.settings,
          )
        : undefined,
    project,
    style: voiceStyle(voice),
    links:
      input.plan?.settings?.links === "off"
        ? []
        : links.map((l, i) => ({ id: "L" + (i + 1), title: l.title })),
    claims,
  };
  const block = input.existing?.blocks.find(
    (b) => b.id === input.target?.block,
  );
  const target =
    block && input.target
      ? {
          ...input.target,
          meta: input.existing?.meta,
          text: input.target.section
            ? block.text
            : block.text.split("\n")[input.target.line],
          claimIds: block.claimIds,
          links: block.links,
        }
      : null;
  if (
    input.mode === "patch" &&
    input.target &&
    (!target?.text ||
      input.plan?.outline.some((o) => o.id === target.block && o.locked))
  )
    throw Error("schema");
  return { claims, evidence, target };
}

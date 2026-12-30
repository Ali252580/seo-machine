import { z } from "zod";

export const rewriteSchema = z.object({
  original: z.string().trim().min(30).max(900),
  replacement: z.string().trim().min(25).max(1100),
});
const metrics = z.object({
  clicks: z.number(),
  impressions: z.number(),
  ctr: z.number(),
  position: z.number(),
});
export const fixSchema = z.object({
  id: z.string(),
  page: z.string().url(),
  reason: z.string(),
  evidence: z.string(),
  titles: z.array(z.string()).optional(),
  originalTitle: z.string(),
  title: z.string(),
  rewrite: rewriteSchema.nullable(),
  created: z.string(),
  state: z.enum([
    "review",
    "draft",
    "tracking",
    "complete",
    "dismissed",
    "stale",
  ]),
  actor: z.string().optional(),
  approved: z.string().optional(),
  draft: z.string().optional(),
  verified: z.string().optional(),
  note: z.string().optional(),
  site: z.string().optional(),
  results: z.array(
    z.object({ days: z.number(), before: metrics, after: metrics }),
  ),
});
export type Fix = z.infer<typeof fixSchema>;
export type Source = {
  titles?: string[];
  url: string;
  title: string | null;
  text: string;
};
type Proposal = {
  page: string | null;
  pageTitle?: string | null;
  evidence: string;
  plan?: {
    decision: string;
    rationale: string;
    suggestedTitle: string | null;
    rewrite?: Fix["rewrite"];
  };
};
export function propose(item: Proposal, now: string, id: string): Fix | null {
  const plan = item.plan;
  if (!item.page || !item.pageTitle || plan?.decision !== "improve")
    return null;
  const title = plan.suggestedTitle?.trim() || item.pageTitle;
  const rewrite = plan.rewrite ?? null;
  if (/[<>\r\n]/u.test(title) || (title === item.pageTitle && !rewrite))
    return null;
  if (
    rewrite &&
    (rewrite.original === rewrite.replacement ||
      /[<>\r\n]/u.test(rewrite.replacement))
  )
    return null;
  return {
    id,
    page: item.page,
    originalTitle: item.pageTitle,
    title,
    rewrite,
    reason: plan.rationale,
    evidence: item.evidence,
    created: now,
    state: "review",
    results: [],
  };
}
export function matches(fix: Fix, page: Source | undefined, live: boolean) {
  if (
    !page ||
    new URL(page.url).href !== new URL(fix.page).href ||
    page.title !== (live ? fix.title : fix.originalTitle)
  )
    return false;
  if (page.titles && (live || !fix.titles) && page.titles.length !== 1)
    return false;
  if (
    fix.titles &&
    !live &&
    JSON.stringify(fix.titles) !== JSON.stringify(page.titles)
  )
    return false;
  const edit = fix.rewrite;
  if (!edit) return true;
  const lines = page.text.split("\n");
  return (
    lines.filter((line) => line === (live ? edit.replacement : edit.original))
      .length === 1 && !lines.includes(live ? edit.original : edit.replacement)
  );
}
export function decide(
  fix: Fix,
  action: "approve" | "dismiss",
  actor: string,
  now: string,
  page?: Source,
): Fix {
  if (
    action === "dismiss" &&
    ["draft", "review", "tracking"].includes(fix.state)
  )
    return { ...fix, state: "dismissed", note: undefined, actor };
  if (action !== "approve" || fix.state !== "review" || !page)
    throw new Error("اصلاح قابل تأیید نیست.");
  if (!matches(fix, page, false))
    return {
      ...fix,
      state: "stale",
      note: "صفحه تغییر کرده است. تحلیل تازه لازم است.",
    };
  const draft = [
    fix.titles
      ? "<title>" + fix.title.replaceAll("&", "&amp;") + "</title>"
      : fix.title,
    fix.rewrite?.replacement,
  ]
    .filter(Boolean)
    .join("\n\n");
  return {
    ...fix,
    state: "draft",
    draft,
    actor,
    approved: now,
    note: undefined,
  };
}
export function verify(fix: Fix, page: Source | undefined, now: string): Fix {
  if (fix.state !== "draft") throw new Error("پیش‌نویس تأیید نشده است.");
  if (!matches(fix, page, true))
    return {
      ...fix,
      note: page
        ? "هنوز تغییر تأییدشده در صفحه دیده نشد."
        : "صفحه در دسترس نبود.",
    };
  return { ...fix, state: "tracking", verified: now, note: undefined };
}
export function record(
  fix: Fix,
  result: Fix["results"][number],
  site: string,
): Fix {
  if (
    fix.state !== "tracking" ||
    !fix.verified ||
    [7, 14, 30][fix.results.length] !== result.days ||
    (fix.site && site !== fix.site)
  )
    throw new Error("بازه یا سایت ناسازگار است.");
  const results = [...fix.results, result];
  return {
    ...fix,
    results,
    site,
    note: undefined,
    state: results.length === 3 ? "complete" : "tracking",
  };
}

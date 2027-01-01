import { z } from "zod";
import { planSchema, reference, publicUrl, type Plan } from "./editorial";
export const article = z.strictObject({
  title: z.string(),
  meta: z.string(),
  blocks: z.array(
    z.strictObject({
      id: z.string(),
      text: z.string(),
      claimIds: z.array(z.string()),
      links: z.array(z.string()),
    }),
  ),
});
export const liveInput = z
  .strictObject({
    projectId: z.string().uuid(),
    plan: planSchema.optional(),
    target: z
      .strictObject({
        block: z.string().regex(/^B[1-9]\d?$/),
        line: z.number().int().min(0).max(100),
      })
      .optional(),
    mode: z.enum(["standard", "quick", "deep", "patch"]).optional(),
    deepOptIn: z.boolean().optional(),
    existing: article.optional(),
    parent: z.string().uuid().optional(),
    revisionNote: z.string().trim().min(12).max(500).optional(),
    requestId: z.string().uuid(),
    title: z.string().trim().min(5).max(160),
    keyword: z.string().trim().min(2).max(100),
    brief: z.string().trim().min(10).max(400),
    sources: z.array(reference).min(1).max(8),
  })
  .refine(
    (v) =>
      (v.mode !== "deep" || v.deepOptIn === true) &&
      (v.mode !== "patch" || (!!v.parent && !!v.revisionNote)) &&
      (v.mode === "quick" || v.mode === "patch"
        ? !!v.existing && JSON.stringify(v.existing).length < 18000
        : !v.existing) &&
      new Set(
        v.sources.map((s) =>
          URL.canParse(s.url) ? new URL(s.url).href : s.url,
        ),
      ).size === v.sources.length &&
      (!v.plan ||
        v.plan.outline.every((o) =>
          o.claimIds.every((id) => Number(id.slice(1)) <= v.sources.length),
        )) &&
      (!v.target || v.mode === "patch"),
  );
export type LiveInput = z.infer<typeof liveInput>;
export const critique = z.strictObject({
  verdict: z.enum(["pass", "revise", "block"]),
  findings: z.array(
    z.strictObject({
      block: z.string(),
      quote: z.string(),
      rule: z.string(),
      reason: z.string(),
      severity: z.enum(["warn", "block"]),
    }),
  ),
});
export type Article = z.infer<typeof article>;

const esc = (s: string) =>
  s.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
export function toEditor(
  d: Article,
  plan?: Plan,
  sources: LiveInput["sources"] = [],
  legacyInline = false,
) {
  const references = new Set<string>();
  const link = (url: string, label: string) =>
    publicUrl.safeParse(url).success
      ? '<a href="' + esc(url) + '">' + esc(label) + "</a>"
      : "";

  const html = d.blocks
    .map(
      (b, i) =>
        b.text
          .split(/\n+/)
          .map((s) => s.trim())
          .filter(Boolean)
          .map((line, j, lines) => {
            if (line.startsWith("|")) {
              if (lines[j - 1]?.startsWith("|")) return "";
              const rows = lines
                .slice(j)
                .slice(
                  0,
                  lines.slice(j).findIndex((l) => !l.startsWith("|")) < 0
                    ? undefined
                    : lines.slice(j).findIndex((l) => !l.startsWith("|")),
                );
              const cells = rows.map((r) =>
                r
                  .split("|")
                  .slice(1, -1)
                  .map((c) => esc(c.trim())),
              );
              if (
                cells[0].length < 2 ||
                cells.some((row) => row.length !== cells[0].length)
              )
                return "<p>" + esc(rows.join(" ")) + "</p>";
              return (
                "<table><thead><tr><th>" +
                cells[0].join("</th><th>") +
                "</th></tr></thead><tbody>" +
                cells
                  .slice(1)
                  .map(
                    (row) => "<tr><td>" + row.join("</td><td>") + "</td></tr>",
                  )
                  .join("") +
                "</tbody></table>"
              );
            }
            return i && j === 0
              ? plan?.outline.find((o) => o.id === b.id)?.level === 3
                ? "<h3>" + esc(line) + "</h3>"
                : "<h2>" + esc(line) + "</h2>"
              : "<p>" + esc(line) + "</p>";
          })
          .join("") +
        (() => {
          const refs = [...new Set(b.claimIds)].flatMap((id) => {
            const s = sources[Number(id.slice(1)) - 1];
            return /^c[1-8]$/.test(id) && s?.proof
              ? [link(s.url, s.title || new URL(s.url).hostname)]
              : [];
          });
          if (!legacyInline) {
            for (const ref of refs) if (ref) references.add(ref);
            refs.length = 0;
          }
          for (const id of new Set(b.links)) {
            const item = plan?.links[Number(id.slice(1)) - 1];
            if (/^L[1-8]$/.test(id) && item)
              refs.push(link(item.url, item.title));
          }
          return refs.length ? "<p>" + refs.join(" · ") + "</p>" : "";
        })(),
    )
    .join("");
  if (!references.size) return html;
  const label = plan && !plan.locale.startsWith("fa") ? "Sources" : "منابع";
  return (
    html +
    "<p><strong>" +
    label +
    "</strong></p><ul>" +
    [...references].map((ref) => "<li>" + ref + "</li>").join("") +
    "</ul>"
  );
}
export function draftHtml(
  d: Article,
  plan?: Plan,
  sources: LiveInput["sources"] = [],
) {
  const lang = plan?.locale ?? "fa";
  return (
    '<!doctype html><html dir="' +
    (/^(fa|ar|he|ur)/.test(lang) ? "rtl" : "ltr") +
    '" lang="' +
    lang +
    '"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>' +
    esc(d.title) +
    '</title><meta name="description" content="' +
    esc(d.meta).replaceAll('"', "&quot;") +
    '"></head><body><h1>' +
    esc(d.title) +
    "</h1>" +
    toEditor(d, plan, sources) +
    "</body></html>"
  );
}
export const liveCap = 0.16;
export const axes = ["هدف", "صحت", "فارسی", "اصالت", "ساختار", "سئو"] as const;
export const dimension = z.strictObject({
  axis: z.enum(axes),
  score: z.enum(["0", "1", "2", "3", "4", "5"]),
  block: z.string(),
  quote: z.string(),
  reason: z.string(),
});
export const assessment = critique.extend({ ratings: z.array(dimension) });
export const weights = [20, 25, 20, 15, 10, 10];
export function grade(ratings: z.infer<typeof dimension>[]) {
  return axes.reduce(
    (v, axis, i) =>
      v +
      (Number(ratings.find((r) => r.axis === axis)?.score ?? 0) * weights[i]) /
        5,
    0,
  );
}

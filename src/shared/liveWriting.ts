import { z } from "zod";
export const pilotProject = "d45ce6fa-4ebb-473b-b54d-da7eafbd6fd3";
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
    projectId: z.literal(pilotProject),
    mode: z.enum(["standard", "quick", "deep", "patch"]).optional(),
    deepOptIn: z.boolean().optional(),
    existing: article.optional(),
    parent: z.string().uuid().optional(),
    revisionNote: z.string().trim().min(12).max(500).optional(),
    requestId: z.string().uuid(),
    title: z.string().trim().min(5).max(160),
    keyword: z.string().trim().min(2).max(100),
    brief: z.string().trim().min(10).max(400),
    sources: z
      .array(
        z.strictObject({
          url: z
            .string()
            .url()
            .max(250)
            .refine(
              (v) =>
                v.startsWith("https://") &&
                URL.canParse(v) &&
                !new URL(v).username &&
                !new URL(v).password &&
                !new URL(v).search,
            ),
          note: z.string().trim().min(25).max(480),
        }),
      )
      .length(2),
  })
  .refine(
    (v) =>
      (v.mode !== "deep" || v.deepOptIn === true) &&
      (v.mode !== "patch" || (!!v.parent && !!v.revisionNote)) &&
      (v.mode === "quick" || v.mode === "patch"
        ? !!v.existing && JSON.stringify(v.existing).length < 18000
        : !v.existing) &&
      v.sources.length === 2 &&
      v.sources.every((s) => URL.canParse(s.url)) &&
      new URL(v.sources[0].url).hostname.replace(/^www\./, "") !==
        new URL(v.sources[1].url).hostname.replace(/^www\./, ""),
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
export function toEditor(d: Article) {
  return d.blocks
    .map((b, i) =>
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
                .map((row) => "<tr><td>" + row.join("</td><td>") + "</td></tr>")
                .join("") +
              "</tbody></table>"
            );
          }
          return i && j === 0
            ? "<h2>" + esc(line) + "</h2>"
            : "<p>" + esc(line) + "</p>";
        })
        .join(""),
    )
    .join("");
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

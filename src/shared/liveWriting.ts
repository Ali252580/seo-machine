import { z } from "zod";
export const pilotProject = "d45ce6fa-4ebb-473b-b54d-da7eafbd6fd3";
export const liveInput = z
  .strictObject({
    projectId: z.literal(pilotProject),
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
      v.sources.length === 2 &&
      v.sources.every((s) => URL.canParse(s.url)) &&
      new URL(v.sources[0].url).hostname.replace(/^www\./, "") !==
        new URL(v.sources[1].url).hostname.replace(/^www\./, ""),
  );
export type LiveInput = z.infer<typeof liveInput>;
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
        .map((line, j) =>
          i && j === 0
            ? "<h2>" + esc(line) + "</h2>"
            : "<p>" + esc(line) + "</p>",
        )
        .join(""),
    )
    .join("");
}
export const liveCap = 0.16;

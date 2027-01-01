import { planSchema } from "@/shared/editorial";
import type { ProjectEditorState } from "./useProjectEditor";
export function researchContext(e: ProjectEditorState) {
  const gsc = e.research?.searchConsole;
  const demand =
    gsc?.status === "connected"
      ? [
          ...new Set(
            gsc.rows
              .map((r) => r.keys?.[0] ?? "")
              .filter((s) => s && s.length <= 180 && !s.startsWith("http")),
          ),
        ].slice(0, 8)
      : [];
  const links = (e.research?.internalLinks ?? [])
    .flatMap((r) => {
      const link = planSchema.shape.links.element.safeParse(
        r.editorial && {
          url: r.editorial.url,
          title: r.editorial.title,
          proof: r.editorial.proof,
        },
      );
      return link.success ? [link.data] : [];
    })
    .slice(0, 8);
  const results = (e.ready?.serp ?? e.sharedStudy?.search.items ?? [])
    .slice(0, 8)
    .flatMap((r) =>
      r.title
        ? [
            r.title
              .replace(/[<>\r\n]/g, " ")
              .trim()
              .slice(0, 175),
          ]
        : [],
    )
    .filter(Boolean);
  return { demand, links, results };
}

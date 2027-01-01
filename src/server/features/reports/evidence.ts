import { z } from "zod";
import type { Section } from "./finalDocument";
const evidence = z.object({
  source: z.enum(["GSC", "GA4"]),
  scope: z.string(),
  start: z.iso.date(),
  end: z.iso.date(),
  coverage: z.number().min(0).max(1),
  values: z.array(z.number().nullable()).length(4),
  units: z.array(z.string()).length(4),
});
export type Evidence = z.infer<typeof evidence>;
const schema = z.object({
  schemaVersion: z.literal(1),
  hash: z.string().length(64),
  sections: z
    .array(
      z.object({
        title: z.string(),
        status: z.string(),
        observedAt: z.string().nullable(),
        metrics: evidence.optional(),
      }),
    )
    .max(80),
});
const marker = /<!--seo-data:([A-Za-z0-9+/=]+)-->(?=(?:<\/body><\/html>)?\s*$)/;
export function stripEvidence(html: string) {
  return html.replace(marker, "");
}
export function readEvidence(html: string) {
  const raw = marker.exec(html)?.[1];
  if (!raw || raw.length > 96000) return;
  try {
    return schema.parse(
      JSON.parse(
        new TextDecoder().decode(
          Uint8Array.from(atob(raw), (c) => c.charCodeAt(0)),
        ),
      ),
    );
  } catch {
    return;
  }
}
async function digest(input: string) {
  const bytes = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(input),
  );
  return Array.from(new Uint8Array(bytes), (n) =>
    n.toString(16).padStart(2, "0"),
  ).join("");
}
export async function encodeEvidence(
  domain: string,
  parts: Section[],
  speed: unknown,
) {
  const hash = await digest(
    JSON.stringify([
      domain,
      parts.map((p) => ({ ...p, at: p.at?.slice(0, 10) ?? null })),
      speed,
    ]),
  );
  const sections = await Promise.all(
    parts.map(async (p) => ({
      title: p.title,
      status: p.level,
      observedAt: p.at ?? null,
      metrics: p.metrics
        ? { ...p.metrics, scope: await digest(p.metrics.scope) }
        : undefined,
    })),
  );
  const bytes = new TextEncoder().encode(
    JSON.stringify(schema.parse({ schemaVersion: 1, hash, sections })),
  );
  return {
    hash,
    comment:
      "<!--seo-data:" +
      btoa(Array.from(bytes, (b) => String.fromCharCode(b)).join("")) +
      "-->",
  };
}
export function compatible(a?: Evidence, b?: Evidence) {
  if (
    !a ||
    !b ||
    a.source !== b.source ||
    a.scope !== b.scope ||
    a.coverage !== 1 ||
    b.coverage !== 1 ||
    JSON.stringify(a.units) !== JSON.stringify(b.units)
  )
    return false;
  const span = Date.parse(a.end) - Date.parse(a.start);
  return (
    span >= 0 &&
    span === Date.parse(b.end) - Date.parse(b.start) &&
    a.end < b.start
  );
}

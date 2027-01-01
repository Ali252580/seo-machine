import { createHmac, timingSafeEqual } from "node:crypto";
import { getOptionalEnvValue } from "@/server/lib/runtime-env";
import type { LiveInput } from "@/shared/liveWriting";
import type { EnsuredProject } from "@/middleware/ensure-user/types";
import { z } from "zod";
const host = (domain: string | null) => {
  try {
    return new URL(
      domain?.includes("://") ? domain : "https://" + (domain ?? ""),
    ).hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
};
type Project = Pick<
  EnsuredProject,
  "id" | "domain" | "languageCode" | "locationCode"
>;
export function allowed(project: Project, config?: string) {
  try {
    if (
      !z.string().uuid().safeParse(project.id).success ||
      !host(project.domain)
    )
      return false;
    // Only an explicit operator restriction narrows the project membership check.
    if (!config?.trim()) return true;
    const restrictions = z
      .record(z.string().uuid(), z.string().min(1))
      .parse(JSON.parse(config));
    return (
      Object.hasOwn(restrictions, project.id) &&
      host(restrictions[project.id]) === host(project.domain)
    );
  } catch {
    return false;
  }
}
export const enabled = async (p: Project) =>
  allowed(p, await getOptionalEnvValue("WRITING_V2_PROJECTS"));
type RecordData = {
  url: string;
  title?: string;
  note?: string;
  language?: string;
};
export function seal(
  key: string,
  projectId: string,
  kind: "link" | "source",
  entry: RecordData,
  at = new Date().toISOString(),
) {
  const signature = createHmac("sha256", key)
    .update(
      JSON.stringify([
        "editorial-v1",
        projectId,
        kind,
        entry.url,
        entry.title,
        entry.note,
        entry.language,
        at,
      ]),
    )
    .digest("hex");
  return { at, signature };
}
export async function attest<
  T extends { url: string; title: string; excerpt?: string; language?: string },
>(projectId: string, kind: "link" | "source", rows: T[]) {
  const key = await getOptionalEnvValue("BETTER_AUTH_SECRET");
  return rows.map((r) => {
    const note = kind === "source" ? sourceNote(r.excerpt) : undefined;
    const entry = {
      url: r.url,
      title: r.title
        .replace(/[<>\r\n]/g, " ")
        .trim()
        .slice(0, 180)
        .trim(),
      note,
      language: kind === "source" ? r.language : undefined,
    };
    return {
      ...r,
      ...(key && key.length >= 32
        ? { editorial: { ...entry, proof: seal(key, projectId, kind, entry) } }
        : {}),
    };
  });
}
export async function verifyPlan(p: Project, v: LiveInput) {
  const key = await getOptionalEnvValue("BETTER_AUTH_SECRET");
  const valid = (
    kind: "link" | "source",
    r: RecordData & { proof?: { at: string; signature: string } },
  ) => {
    if (!r.proof || !key || key.length < 32) return false;
    const age = Date.now() - Date.parse(r.proof.at);
    return (
      age >= 0 &&
      age < 30 * 86400000 &&
      timingSafeEqual(
        Buffer.from(seal(key, p.id, kind, r, r.proof.at).signature),
        Buffer.from(r.proof.signature),
      )
    );
  };
  if (
    v.projectId !== p.id ||
    !v.plan ||
    v.plan.locale !== p.languageCode ||
    v.plan.action === "merge_review" ||
    v.plan.action === "needs_input"
  )
    return false;
  return (
    v.sources.every((s) => !s.proof || valid("source", s)) &&
    v.plan.links.every(
      (r) => host(r.url) === host(p.domain) && valid("link", r),
    )
  );
}

export function sourceNote(text?: string) {
  const clean = text?.replace(/\s+/g, " ").trim();
  if (!clean || clean.length <= 480) return clean;
  const start = clean.slice(0, 480).trim();
  const end =
    Math.max(...[".", "!", "?", "؟"].map((s) => start.lastIndexOf(s))) + 1;
  return end >= 60 ? start.slice(0, end) : start;
}

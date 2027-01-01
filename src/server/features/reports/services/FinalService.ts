import { encodeEvidence, readEvidence } from "../evidence";
import { REPORT_MAX_HTML_BYTES } from "@/types/schemas/reports";
import { embedPhotos } from "../../speed/reportPhotos";
import { ReportService } from "./ReportService";
import { ReportRepository } from "../repositories/ReportRepository";
import { collectFinal, type FinalContext } from "../finalSources";
import { finalDocument } from "../finalDocument";
import { checkScope } from "../../accountPolicy";
import { AppError } from "@/server/lib/errors";
import { scopeFor } from "../../speed/storage";

export async function createFinal(
  ctx: FinalContext,
  fresh = false,
  goal?: "engaged" | "events",
) {
  checkScope(ctx.blocked, "reports");
  const id = ctx.projectId;
  const scope = await scopeFor(id);
  const { parts, speed } = await collectFinal(
    ctx,
    fresh,
    ctx.role.split(",").includes("owner") ? goal : undefined,
  );
  if (!parts.length) throw new AppError("FORBIDDEN");
  const at = new Date();
  const evidence = await encodeEvidence(scope.domain ?? "", parts, speed);
  const doc = finalDocument(
    scope.domain || "دامنه ثبت نشده",
    at.toISOString(),
    parts,
    speed,
    evidence.comment.length,
  );
  doc.html = doc.html.replace(
    /<\/body><\/html>$/,
    (end) => evidence.comment + end,
  );
  if (
    speed?.plans?.length &&
    new TextEncoder().encode(doc.html).length < REPORT_MAX_HTML_BYTES
  )
    doc.html = await embedPhotos(doc.html, speed.plans, scope.domain);
  const name =
    doc.title +
    " · " +
    at.toLocaleDateString("fa-IR", {
      timeZone: "Asia/Tehran",
      dateStyle: "medium",
    });
  if ((await scopeFor(id)).stamp !== scope.stamp)
    throw new AppError("CONFLICT");
  for (let i = 1; i <= 100; i++) {
    const title =
      name + (i === 1 ? "" : " · نسخهٔ " + i.toLocaleString("fa-IR"));
    const prior = await ReportRepository.findReportByTitle(id, title);
    if (prior) {
      const saved = await ReportService.getReportWithHtml(id, prior.id);
      if (
        saved.report.skill === "seo-final" &&
        saved.report.createdBy === "OpenSEO" &&
        (saved.html === doc.html ||
          readEvidence(saved.html)?.hash === evidence.hash)
      )
        return { reportId: prior.id, existing: true };
      continue;
    }
    const result = await ReportService.saveReport({
      ...doc,
      title,
      projectId: id,
      organizationId: ctx.organizationId,
      createdByUserId: ctx.userId,
      createdBy: "OpenSEO",
      skill: "seo-final",
    });
    return { reportId: result.reportId, existing: false };
  }
  throw new AppError("CONFLICT");
}

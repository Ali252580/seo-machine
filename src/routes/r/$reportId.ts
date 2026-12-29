import { env } from "cloudflare:workers";
import { snapshotView } from "@/server/features/reports/snapshotView";
import { createFileRoute } from "@tanstack/react-router";
import { isHostedAuthMode } from "@/lib/auth-mode";
import { resolveUserContextFromHeaders } from "@/middleware/ensure-user/resolve";
import { ProjectRepository } from "@/server/features/projects/repositories/ProjectRepository";
import { ReportRepository } from "@/server/features/reports/repositories/ReportRepository";
import { asAppError } from "@/server/lib/errors";
import { reportDocumentResponse, textResponse } from "@/shared/report-sandbox";

// The report viewer: the stored document, with a visual layout for built-in snapshots, from the app's
// own origin and locked down by REPORT_CSP. A raw-Response route, so no React
// and no `_authenticated` guard runs — this handler does its own auth.

// One body for "no such report" and "another organization's report", so report
// ids cannot be probed for existence. An archived project of the reader's own
// organization gets its own message: the reader is already a member, so naming
// it leaks nothing and "does not exist" would send them hunting.
const NOT_FOUND_BODY =
  "This report does not exist or you do not have access to it.";

const reportNotFound = () => textResponse(NOT_FOUND_BODY, 404);

async function handleReportRequest(
  reportId: string,
  request: Request,
): Promise<Response> {
  let context;
  try {
    context = await resolveUserContextFromHeaders(request.headers);
    if (context.blocked?.includes("reports")) return reportNotFound();
  } catch (error) {
    // Only a missing session is answered here, and only in hosted mode. A
    // config or session-store failure must not masquerade as "you are logged
    // out", and the self-hosted modes have no sign-in page to complete.
    if (asAppError(error)?.code === "FORBIDDEN") return reportNotFound();
    if (asAppError(error)?.code !== "UNAUTHENTICATED") throw error;
    if (!isHostedAuthMode(env.AUTH_MODE)) {
      return textResponse("Sign in to read this report.", 401);
    }
    // The most likely real entry: someone opening a report link in a browser
    // whose session expired.
    const target = `/r/${encodeURIComponent(reportId)}`;
    return new Response(null, {
      status: 302,
      headers: {
        Location: `/sign-in?redirect=${encodeURIComponent(target)}`,
        "Cache-Control": "private, no-store",
      },
    });
  }

  // Reads go through the repository rather than ReportService: the service's
  // job is the save-time caps and refusal copy, and the only policy on a render
  // is the authorization below, which happens here. Authorize before touching
  // the `html` column, so an unauthorized request never pulls a document onto
  // the worker's heap.
  const projectId = await ReportRepository.getReportProjectId(reportId);
  if (!projectId) return reportNotFound();

  // The canonical project-access check — org ownership plus "not archived" —
  // the same one ensureUserMiddleware uses for server functions. Org ids are
  // never compared by hand.
  const project = await ProjectRepository.getProjectForOrganization(
    projectId,
    context.organizationId,
  );
  if (!project) {
    const archived = await ProjectRepository.getArchivedProjectForOrganization(
      projectId,
      context.organizationId,
    );
    if (!archived) return reportNotFound();
    return textResponse(
      `This project is archived, so its reports are hidden. Restore ${archived.name} to read them.`,
      404,
    );
  }

  const html = await ReportRepository.getReportHtml(projectId, reportId);
  if (html === null) return reportNotFound();

  // Print mode. "Export" in the app opens `/r/<id>?print=1`, and the appended
  // script is the only thing that makes that a one-click path: the tab opens
  // the browser's print dialog itself.
  const print = new URL(request.url).searchParams.get("print") === "1";

  // Only authenticated project members can request additional Search Console
  // data. Public share links continue to show only what was already saved.
  let trends;
  if (
    html.includes("گزارش عملکرد سایت") &&
    html.includes("مقایسهٔ شاخص‌ها") &&
    html.length <= 250000
  ) {
    const metadata = await ReportRepository.getReport(projectId, reportId);
    if (
      metadata?.skill === "search-performance" &&
      metadata.createdBy === "OpenSEO"
    ) {
      trends = await import("@/server/features/reports/snapshotTrends")
        .then(({ readTrends }) => readTrends(projectId, html))
        .catch(() => null);
    }
  }
  return reportDocumentResponse(snapshotView(html, trends), {
    print,
    cacheControl: "private, no-store",
  });
}

// Handler only, and no `component` on purpose: a component would pull this file
// (and `cloudflare:workers` with it) into the client bundle. That leaves
// `/r/$reportId` matchable but componentless in the client route tree, so
// anything navigating to it client-side must hard-navigate — see
// isDocumentRoute in src/lib/auth-redirect.ts.
export const Route = createFileRoute("/r/$reportId")({
  server: {
    handlers: {
      GET: ({ params, request }) =>
        handleReportRequest(params.reportId, request),
    },
  },
});

export { handleReportRequest, NOT_FOUND_BODY };

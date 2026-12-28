import { ExternalUrlCell } from "@/client/components/table/url";
import { useMemo, useState } from "react";
import { ChevronRight } from "lucide-react";
import { sort } from "remeda";
import {
  getIssueDescriptor,
  ISSUE_SEVERITY_ORDER,
  type IssueSeverity,
} from "@/shared/audit-issues";
import type { AuditResultsData } from "@/client/features/audit/results/types";
import { auditIssueCopy } from "@/shared/auditIssueCopy";

type AuditIssueRow = AuditResultsData["issues"][number];

const MAX_RENDERED_URLS = 100;

const SEVERITY_DOT: Record<IssueSeverity, string> = {
  critical: "bg-error",
  warning: "bg-warning",
  info: "bg-base-content/30",
};

const SEVERITY_RULE: Record<IssueSeverity, string> = {
  critical: "border-l-error/60",
  warning: "border-l-warning/60",
  info: "border-l-base-content/20",
};

const SEVERITY_LABEL: Record<IssueSeverity, string> = {
  critical: "بحرانی",
  warning: "هشدار",
  info: "نکته",
};
const accessIssues = new Set([
  "broken-page",
  "redirect-loop",
  "server-error",
  "broken-internal-link",
  "blocked-page",
]);

interface IssueGroup {
  issueType: string;
  severity: IssueSeverity;
  title: string;
  howToFix: string;
  issues: AuditIssueRow[];
}

export function resolveIssueSeverity(issue: {
  issueType: string;
  severity: string;
}): IssueSeverity {
  const descriptor = getIssueDescriptor(issue.issueType);
  if (descriptor) return descriptor.severity;
  return issue.severity === "critical" || issue.severity === "warning"
    ? issue.severity
    : "info";
}

function groupIssues(issues: AuditIssueRow[]): IssueGroup[] {
  const groups = new Map<string, IssueGroup>();
  for (const issue of issues) {
    let group = groups.get(issue.issueType);
    if (!group) {
      const [title, howToFix] = auditIssueCopy(issue.issueType);
      group = {
        issueType: issue.issueType,
        severity: resolveIssueSeverity(issue),
        title,
        howToFix,
        issues: [],
      };
      groups.set(issue.issueType, group);
    }
    group.issues.push(issue);
  }

  return sort(
    Array.from(groups.values()),
    (a, b) =>
      ISSUE_SEVERITY_ORDER[a.severity] - ISSUE_SEVERITY_ORDER[b.severity] ||
      Number(accessIssues.has(b.issueType)) -
        Number(accessIssues.has(a.issueType)) ||
      b.issues.length - a.issues.length,
  );
}

export function IssuesView({ issues }: { issues: AuditIssueRow[] }) {
  const [severityFilter, setSeverityFilter] = useState<IssueSeverity | "all">(
    "all",
  );
  const groups = useMemo(() => groupIssues(issues), [issues]);

  const sections = useMemo(
    () =>
      (["critical", "warning", "info"] as const)
        .map((severity) => ({
          severity,
          groups: groups.filter((group) => group.severity === severity),
        }))
        .filter((section) => section.groups.length > 0),
    [groups],
  );

  if (issues.length === 0) {
    return (
      <div className="py-10 text-center text-base-content/60">
        <p className="font-medium">ایرادی برای این ممیزی ثبت نشده است.</p>
        <p className="text-sm mt-1">
          نتیجه به صفحات و بررسی‌های همین خزش محدود است.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div
        role="group"
        aria-label="شدت ایرادهای ممیزی"
        className="flex flex-wrap gap-2"
      >
        <button
          type="button"
          className={`btn btn-sm ${severityFilter === "all" ? "btn-primary" : "btn-outline"}`}
          aria-pressed={severityFilter === "all"}
          onClick={() => setSeverityFilter("all")}
        >
          همهٔ موارد ({issues.length.toLocaleString("fa-IR")})
        </button>
        {sections.map(({ severity, groups: sectionGroups }) => (
          <button
            type="button"
            key={severity}
            className={`btn btn-sm ${severityFilter === severity ? "btn-primary" : "btn-outline"}`}
            aria-pressed={severityFilter === severity}
            onClick={() => setSeverityFilter(severity)}
          >
            {SEVERITY_LABEL[severity]} (
            {sectionGroups
              .reduce((sum, group) => sum + group.issues.length, 0)
              .toLocaleString("fa-IR")}
            )
          </button>
        ))}
      </div>
      <div className="overflow-hidden rounded-lg border border-base-300">
        {sections
          .filter(
            ({ severity }) =>
              severityFilter === "all" || severityFilter === severity,
          )
          .map((section) => (
            <IssueSection key={section.severity} section={section} />
          ))}
      </div>
    </div>
  );
}

function IssueSection({
  section,
}: {
  section: { severity: IssueSeverity; groups: IssueGroup[] };
}) {
  const issueCount = section.groups.reduce(
    (sum, group) => sum + group.issues.length,
    0,
  );

  return (
    <div className="border-t border-base-300 first:border-t-0">
      <div className="flex items-center gap-2 bg-base-200/60 px-4 py-1.5 border-b border-base-300/60">
        <span
          className={`size-1.5 rounded-full ${SEVERITY_DOT[section.severity]}`}
        />
        <span className="text-[11px] font-semibold uppercase tracking-wider text-base-content/60">
          {SEVERITY_LABEL[section.severity]}
        </span>
        <span className="text-[11px] tabular-nums text-base-content/40">
          {issueCount}
        </span>
      </div>
      <div className="divide-y divide-base-300/60">
        {section.groups.map((group) => (
          <IssueRow key={group.issueType} group={group} />
        ))}
      </div>
    </div>
  );
}

function IssueRow({ group }: { group: IssueGroup }) {
  const [open, setOpen] = useState(false);

  return (
    <div
      className={
        open
          ? `border-l-2 ${SEVERITY_RULE[group.severity]} bg-base-200/20`
          : "border-l-2 border-l-transparent"
      }
    >
      <button
        type="button"
        className="w-full flex items-center gap-3 px-4 py-2.5 text-start hover:bg-base-200/40 transition-colors"
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
      >
        <span
          className={`size-2 shrink-0 rounded-full ${SEVERITY_DOT[group.severity]}`}
        />
        <span className="text-sm font-medium flex-1 min-w-0 truncate">
          {group.title}
        </span>
        <span className="text-xs tabular-nums text-base-content/50 shrink-0">
          {group.issues.length.toLocaleString("fa-IR")} صفحه
        </span>
        <ChevronRight
          className={`size-4 shrink-0 text-base-content/40 transition-transform ${
            open ? "rotate-90" : ""
          }`}
        />
      </button>

      {open && (
        <div className="pl-9 pr-4 pb-4 pt-0.5 space-y-3">
          {group.howToFix && (
            <p className="text-sm max-w-prose">
              <span className="font-medium">روش رفع: </span>
              <span className="text-base-content/80">{group.howToFix}</span>
            </p>
          )}
          <AffectedUrlList issues={group.issues} />
        </div>
      )}
    </div>
  );
}

function AffectedUrlList({ issues }: { issues: AuditIssueRow[] }) {
  const rendered = issues.slice(0, MAX_RENDERED_URLS);
  const remaining = issues.length - rendered.length;

  return (
    <div className="max-h-[320px] overflow-y-auto rounded border border-base-300/60 bg-base-100">
      {rendered.map((issue) => (
        <div
          key={issue.id}
          className="px-3 py-1.5 text-sm flex flex-col gap-0.5 border-b border-base-300/50 last:border-b-0"
        >
          <ExternalUrlCell
            value={issue.pageUrl}
            className="inline-flex items-center gap-1 link link-hover text-base-content/80"
          />
          <IssueDetails detailsJson={issue.detailsJson} />
        </div>
      ))}
      {remaining > 0 && (
        <div className="px-3 py-2 text-xs text-base-content/50">
          {remaining.toLocaleString("fa-IR")} مورد دیگر در خروجی CSV ایرادها
          قابل دریافت است.
        </div>
      )}
    </div>
  );
}

function parseDetails(detailsJson: string): Array<[string, unknown]> | null {
  try {
    const parsed: unknown = JSON.parse(detailsJson);
    if (
      typeof parsed === "object" &&
      parsed !== null &&
      !Array.isArray(parsed)
    ) {
      return Object.entries(parsed);
    }
    return null;
  } catch {
    return null;
  }
}

function IssueDetails({ detailsJson }: { detailsJson: string | null }) {
  const details = useMemo(
    () => (detailsJson ? parseDetails(detailsJson) : null),
    [detailsJson],
  );

  if (!details) return null;

  const entries = details.filter(
    ([, value]) => value !== null && value !== undefined,
  );
  if (entries.length === 0) return null;

  return (
    <div className="text-xs text-base-content/60 [overflow-wrap:anywhere]">
      {entries.map(([key, value]) => (
        <div key={key}>
          <bdi>{key}</bdi>
          {" · "}
          {(Array.isArray(value) ? value : [value]).map((v, i) => (
            <span key={i}>
              {i > 0 && " ← "}
              {typeof v === "string" && /^https?:\/\//i.test(v) ? (
                <ExternalUrlCell value={v} />
              ) : (
                <bdi>{String(v)}</bdi>
              )}
            </span>
          ))}
        </div>
      ))}
    </div>
  );
}

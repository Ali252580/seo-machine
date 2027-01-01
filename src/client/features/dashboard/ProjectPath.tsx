import { Link } from "@tanstack/react-router";
import {
  ArrowLeft,
  Gauge,
  ScanSearch,
  BookMarked,
  FileChartColumn,
  Bot,
  FilePenLine,
} from "lucide-react";
import { nextProjectStep } from "./nextProjectStep";

export function ProjectPath({
  projectId,
  domain,
  connected,
  audit,
}: {
  projectId: string;
  domain: string | null;
  connected: boolean;
  audit?: {
    status: string;
    pagesCrawled: number;
    totalIssueTypes: number;
  } | null;
}) {
  const params = { projectId };
  const step = nextProjectStep(domain, connected, audit);
  const actions = [
    [ScanSearch, "ممیزی سایت", "/p/$projectId/audit"],
    [Gauge, "سرعت سایت", "/p/$projectId/speed"],
    [Bot, "معرفی برند", "/p/$projectId/ai-visibility"],
    [BookMarked, "کلمات ذخیره‌شده", "/p/$projectId/saved"],
    [FilePenLine, "مقالات", "/p/$projectId/content"],
    [FileChartColumn, "گزارش نهایی", "/p/$projectId/reports"],
  ] as const;
  return (
    <section
      aria-label="مسیر کار روی سئوی پروژه"
      className="overflow-hidden rounded-2xl border border-base-300 bg-base-100"
    >
      <Link
        to={step.to}
        params={params}
        className="flex flex-wrap gap-x-4 gap-y-1 px-4 py-3 items-center justify-between bg-primary/5 hover:bg-primary/10 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary"
      >
        <span className="min-w-0 text-sm leading-6">
          <span className="me-2 font-semibold text-primary">قدم بعدی</span>
          {step.reason}
        </span>
        <span className="inline-flex items-center gap-2 font-semibold text-sm text-primary min-h-9">
          {step.label}
          <ArrowLeft size={17} aria-hidden />
        </span>
      </Link>
      <nav
        aria-label="اقدام‌های اصلی پروژه"
        className="grid gap-1 p-2 grid-cols-2 sm:grid-cols-3 xl:grid-cols-6"
      >
        {actions.map(([Icon, label, to]) => (
          <Link
            key={to}
            to={to}
            params={params}
            className="flex min-h-11 items-center gap-2 rounded-xl px-2 py-2 text-sm font-medium hover:bg-base-200 focus-visible:outline-2 focus-visible:outline-primary"
          >
            <Icon size={18} className="shrink-0 text-primary" aria-hidden />
            <span>{label}</span>
          </Link>
        ))}
      </nav>
    </section>
  );
}

import { AutomationOverview } from "@/client/features/projects/AutomationOverview";
import { SeoFixes } from "@/client/features/projects/SeoFixes";
import { WorkspaceTitle } from "@/client/components/WorkspaceTitle";
import { KeywordQueue } from "@/client/features/content/KeywordQueue";
import { createFileRoute, Link, useLocation } from "@tanstack/react-router";
import { PeriodicRecommendationsCard } from "@/client/features/dashboard/PeriodicRecommendationsCard";
import { ProjectAutomationSettings } from "@/client/features/projects/ProjectAutomationSettings";
import { AutomaticSkillReports } from "@/client/features/projects/AutomaticSkillReports";
import { KeywordOpportunities } from "@/client/features/content/KeywordOpportunities";
import { SearchConsoleActions } from "@/client/features/projects/SearchConsoleActions";
export const Route = createFileRoute("/_project/p/$projectId/recommendations")({
  component: RecommendationsPage,
});
import {
  ClipboardList,
  Lightbulb,
  ChartNoAxesCombined,
  ListOrdered,
  Search,
  CalendarClock,
} from "lucide-react";
const tabs = [
  ["seo-skill-results", "اجرا و گزارش", ClipboardList],
  ["seo-proposals", "پیشنهادها", Lightbulb],
  ["search-console-actions", "سرچ کنسول", ChartNoAxesCombined],
  ["architecture-queue", "صف محتوا", ListOrdered],
  ["opportunities", "فرصت کلمات", Search],
  ["seo-schedule", "زمان‌بندی", CalendarClock],
] as const;
function RecommendationsPage() {
  const { projectId } = Route.useParams();
  const hash = useLocation({ select: (l) => l.hash });
  const active =
    hash === "seo-skills"
      ? "seo-schedule"
      : hash.startsWith("plan-")
        ? "architecture-queue"
        : (tabs.find(([id]) => id === hash)?.[0] ?? "seo-skill-results");
  return (
    <main
      className="h-full min-w-0 max-w-full overflow-auto [overflow-wrap:anywhere] px-3 py-4 pb-24 md:px-6"
      dir="rtl"
    >
      <div className="mx-auto max-w-7xl space-y-4">
        <WorkspaceTitle
          kind="automation"
          title="خودکارسازی سئو"
          detail={tabs.find(([id]) => id === active)?.[1]}
        />
        <nav
          aria-label="بخش‌های خودکارسازی"
          className="sticky top-0 z-10 grid grid-cols-2 min-[380px]:grid-cols-3 gap-1 rounded-2xl border border-base-300 bg-base-100 p-1.5 shadow-sm lg:grid-cols-6"
        >
          {tabs.map(([id, label, Icon]) => (
            <Link
              key={id}
              to="/p/$projectId/recommendations"
              params={{ projectId }}
              hash={id}
              hashScrollIntoView={false}
              aria-current={active === id ? "page" : undefined}
              className={
                "flex flex-row min-[380px]:flex-col xl:flex-row items-center justify-center gap-1 lg:gap-2 rounded-xl py-2 min-h-12 text-xs xl:text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-primary " +
                (active === id
                  ? "bg-primary text-primary-content font-bold"
                  : "text-base-content/75 hover:bg-base-200 hover:text-base-content")
              }
            >
              <Icon
                size={18}
                strokeWidth={active === id ? 2.3 : 1.75}
                aria-hidden="true"
              />
              {label}
            </Link>
          ))}
        </nav>
        <div key={projectId}>
          <div id="seo-skill-results" hidden={active !== "seo-skill-results"}>
            {active === "seo-skill-results" && (
              <>
                <AutomationOverview projectId={projectId} />
                <SeoFixes projectId={projectId} />
              </>
            )}
            <AutomaticSkillReports projectId={projectId} />
          </div>
          {active === "architecture-queue" && (
            <KeywordQueue projectId={projectId} />
          )}
          {active === "opportunities" && (
            <KeywordOpportunities projectId={projectId} />
          )}
          {active === "search-console-actions" && (
            <SearchConsoleActions projectId={projectId} />
          )}
          {active === "seo-proposals" && (
            <PeriodicRecommendationsCard projectId={projectId} />
          )}
          {active === "seo-schedule" && (
            <div id="seo-schedule">
              <ProjectAutomationSettings projectId={projectId} />
            </div>
          )}
        </div>
      </div>
    </main>
  );
}

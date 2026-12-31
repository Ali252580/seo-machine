import { SpeedPanel } from "@/client/features/speed/SpeedPanel";
import { useEffect, useRef } from "react";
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
  Gauge,
} from "lucide-react";
const tabs = [
  ["seo-skill-results", "اجرا و گزارش", ClipboardList],
  ["seo-proposals", "پیشنهادها", Lightbulb],
  ["speed", "سرعت سایت", Gauge],
  ["search-console-actions", "سرچ کنسول", ChartNoAxesCombined],
  ["architecture-queue", "صف محتوا", ListOrdered],
  ["opportunities", "فرصت کلمات", Search],
  ["seo-schedule", "زمان‌بندی", CalendarClock],
] as const;
function RecommendationsPage() {
  const { projectId } = Route.useParams();
  const hash = useLocation({ select: (l) => l.hash });
  const selected = useLocation({ select: (l) => l.searchStr });
  const active =
    !hash && new URLSearchParams(selected).get("tab") === "speed"
      ? "speed"
      : hash === "seo-skills"
        ? "seo-schedule"
        : hash.startsWith("plan-")
          ? "architecture-queue"
          : (tabs.find(([id]) => id === hash)?.[0] ?? "seo-skill-results");
  const main = useRef<HTMLElement>(null);
  useEffect(() => {
    if (hash !== "seo-skills" && !hash.startsWith("plan-"))
      main.current?.scrollTo({ top: 0 });
  }, [hash, projectId]);
  return (
    <main
      ref={main}
      className="h-full min-w-0 max-w-full overflow-auto [overflow-wrap:anywhere] px-3 py-3 pb-safe md:px-6 md:pb-8"
      dir="rtl"
    >
      <div className="@container mx-auto max-w-7xl space-y-3 sm:space-y-4">
        <WorkspaceTitle kind="automation" title="خودکارسازی سئو" />
        <nav
          aria-label="بخش‌های خودکارسازی"
          className="grid grid-cols-3 gap-1 rounded-2xl border border-base-300 bg-base-100 p-1.5 @[42rem]:grid-cols-7"
        >
          {tabs.map(([id, label, Icon]) => (
            <Link
              key={id}
              to="/p/$projectId/recommendations"
              params={{ projectId }}
              hash={id}
              hashScrollIntoView={false}
              aria-current={active === id ? "page" : undefined}
              activeOptions={{ includeHash: true }}
              className={
                "flex last:col-span-3 @[42rem]:last:col-span-1 flex-col @[23rem]:flex-row @[42rem]:flex-col @[60rem]:flex-row items-center justify-center gap-1 @[50rem]:gap-2 rounded-xl py-1.5 min-h-11 text-center text-xs @[28rem]:text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-primary " +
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
        <div
          key={projectId}
          className="min-w-0 [&>div[id]]:scroll-mt-60 [&>section[id]]:scroll-mt-60"
        >
          <div id="seo-skill-results" hidden={active !== "seo-skill-results"}>
            {active === "seo-skill-results" && (
              <>
                <AutomationOverview projectId={projectId} />
                <SeoFixes projectId={projectId} />
              </>
            )}
            <AutomaticSkillReports projectId={projectId} />
          </div>
          {active === "speed" && (
            <SpeedPanel projectId={projectId} search={selected} />
          )}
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

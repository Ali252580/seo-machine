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
const tabs = [
  ["seo-skill-results", "اجرا و گزارش"],
  ["seo-proposals", "پیشنهادها"],
  ["search-console-actions", "سرچ کنسول"],
  ["architecture-queue", "صف محتوا"],
  ["opportunities", "فرصت کلمات"],
  ["seo-schedule", "زمان‌بندی"],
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
    <main className="h-full overflow-auto px-3 py-4 pb-24 md:px-6" dir="rtl">
      <div className="mx-auto max-w-5xl space-y-3">
        <h1 className="text-xl font-bold sm:text-2xl">خودکارسازی سئو</h1>
        <nav
          aria-label="بخش‌های خودکارسازی"
          className="grid grid-cols-3 gap-1 rounded-xl bg-base-200 p-1 sm:grid-cols-6"
        >
          {tabs.map(([id, label]) => (
            <Link
              key={id}
              to="/p/$projectId/recommendations"
              params={{ projectId }}
              hash={id}
              hashScrollIntoView={false}
              aria-current={active === id ? "page" : undefined}
              className={
                "btn btn-sm min-h-11 h-auto px-1 text-xs sm:text-sm " +
                (active === id ? "btn-primary" : "btn-ghost")
              }
            >
              {label}
            </Link>
          ))}
        </nav>
        <div key={projectId}>
          <div id="seo-skill-results" hidden={active !== "seo-skill-results"}>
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

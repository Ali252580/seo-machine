import { KeywordQueue } from "@/client/features/content/KeywordQueue";
import { createFileRoute } from "@tanstack/react-router";
import { PeriodicRecommendationsCard } from "@/client/features/dashboard/PeriodicRecommendationsCard";
import { ProjectAutomationSettings } from "@/client/features/projects/ProjectAutomationSettings";
import { AutomaticSkillReports } from "@/client/features/projects/AutomaticSkillReports";
import { KeywordOpportunities } from "@/client/features/content/KeywordOpportunities";
import { SearchConsoleActions } from "@/client/features/projects/SearchConsoleActions";
export const Route = createFileRoute("/_project/p/$projectId/recommendations")({
  component: RecommendationsPage,
});
function RecommendationsPage() {
  const { projectId } = Route.useParams();
  return (
    <main className="h-full overflow-auto px-4 py-6 pb-24 md:px-6" dir="rtl">
      <div className="mx-auto max-w-5xl space-y-4">
        <header className="space-y-3">
          <h1 className="text-2xl font-bold sm:text-3xl">خودکارسازی سئو</h1>
          <nav aria-label="بخش‌های خودکارسازی" className="flex flex-wrap gap-2">
            <a
              className="btn btn-outline btn-sm min-h-10"
              href="#architecture-queue"
            >
              صف تولید محتوا
            </a>
            <a
              className="btn btn-outline btn-sm min-h-10"
              href="#search-console-actions"
            >
              اقدام‌های سرچ کنسول
            </a>
            <a
              className="btn btn-outline btn-sm min-h-10"
              href="#seo-proposals"
            >
              پیشنهادها
            </a>
            <a className="btn btn-ghost btn-sm min-h-10" href="#seo-schedule">
              زمان‌بندی
            </a>
            <a
              className="btn btn-ghost btn-sm min-h-10"
              href="#seo-skill-results"
            >
              اجرا و گزارش مهارت‌ها
            </a>
          </nav>
        </header>
        <KeywordQueue key={projectId} projectId={projectId} />
        <KeywordOpportunities projectId={projectId} />
        <SearchConsoleActions key={projectId} projectId={projectId} />
        <PeriodicRecommendationsCard key={projectId} projectId={projectId} />
        <div id="seo-schedule" className="scroll-mt-6">
          <ProjectAutomationSettings key={projectId} projectId={projectId} />
        </div>
        <div id="seo-skill-results" className="scroll-mt-6">
          <AutomaticSkillReports key={projectId} projectId={projectId} />
        </div>
      </div>
    </main>
  );
}

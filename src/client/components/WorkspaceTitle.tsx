import type { ReactNode } from "react";
import {
  Activity,
  BadgeCheck,
  Bookmark,
  BotMessageSquare,
  ChartNoAxesCombined,
  ClipboardCheck,
  FileChartColumn,
  Files,
  Globe2,
  Feather,
  Link2,
  NotebookText,
  Search,
  Settings2,
  Sparkles,
  TrendingUp,
  Workflow,
} from "lucide-react";

const icons = {
  dashboard: Activity,
  audit: ClipboardCheck,
  brand: BadgeCheck,
  prompt: Sparkles,
  keywords: Search,
  saved: Bookmark,
  domain: Globe2,
  backlinks: Link2,
  performance: ChartNoAxesCombined,
  tracking: TrendingUp,
  automation: Workflow,
  reports: FileChartColumn,
  templates: Files,
  context: NotebookText,
  settings: Settings2,
  chat: BotMessageSquare,
  content: Feather,
};

export function WorkspaceTitle({
  kind,
  children,
  detail,
  id,
}: {
  kind: keyof typeof icons;
  children: ReactNode;
  detail?: ReactNode;
  id?: string;
}) {
  const Icon = icons[kind];
  return (
    <div className="flex min-w-0 items-center gap-3 py-1">
      <span className="grid size-10 sm:size-12 shrink-0 place-items-center rounded-2xl bg-primary/10 text-primary">
        <Icon className="size-5 sm:size-6" aria-hidden="true" />
      </span>
      <div className="min-w-0">
        <h1
          id={id}
          className="text-xl sm:text-2xl font-bold leading-relaxed wrap-anywhere"
        >
          {children}
        </h1>
        {detail && (
          <div className="text-xs leading-6 text-base-content/70 wrap-anywhere">
            {detail}
          </div>
        )}
      </div>
    </div>
  );
}

import type { ReactNode } from "react";
import {
  Activity,
  Network,
  Wallet,
  FolderKanban,
  ShieldCheck,
  LifeBuoy,
  BookOpen,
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
  articles: Feather,
  clusters: Network,
  billing: Wallet,
  projects: FolderKanban,
  admin: ShieldCheck,
  support: LifeBuoy,
  help: BookOpen,
};

export const headerAction =
  "inline-flex min-h-11 min-w-11 max-w-full items-center justify-center gap-1.5 rounded-xl border border-base-300 bg-base-100 px-3 text-xs font-semibold text-primary motion-safe:transition-colors hover:border-primary/40 hover:bg-primary/5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary cursor-pointer disabled:cursor-not-allowed disabled:opacity-60";

export function WorkspaceTitle({
  kind,
  title,
  detail,
  id,
  children,
}: {
  kind: keyof typeof icons;
  title: ReactNode;
  detail?: ReactNode;
  id?: string;
  children?: ReactNode;
}) {
  const Icon = icons[kind];
  return (
    <header className="@container min-w-0 shrink-0 rounded-2xl border border-base-300 bg-base-100 text-base-content">
      <div className="flex flex-col gap-3 p-3 @[43rem]:flex-row @[43rem]:flex-wrap @[43rem]:items-center @[43rem]:justify-between @[43rem]:gap-4 @[43rem]:px-5 @[43rem]:py-4 [&>*]:max-w-full">
        <div className="flex min-w-0 items-center gap-2.5 @[43rem]:flex-[1_1_15rem] @[26rem]:gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary @[26rem]:size-12 @[26rem]:rounded-2xl">
            <Icon className="size-5 @[26rem]:size-6" aria-hidden />
          </span>
          <div className="min-w-0">
            <h1
              id={id}
              className="wrap-anywhere text-lg font-bold @[26rem]:text-2xl"
            >
              {title}
            </h1>
            {detail && (
              <div className="mt-0.5 flex min-w-0 items-center gap-2 wrap-anywhere text-xs leading-5 text-base-content/75">
                {detail}
              </div>
            )}
          </div>
        </div>
        {children}
      </div>
    </header>
  );
}

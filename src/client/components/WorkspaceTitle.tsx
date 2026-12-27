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
  "flex min-h-11 min-w-11 items-center justify-center gap-1.5 rounded-xl border border-white/25 bg-white/10 px-2.5 text-xs font-semibold text-white backdrop-blur-sm motion-safe:transition-colors hover:bg-white/20 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white cursor-pointer disabled:cursor-not-allowed disabled:opacity-60";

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
    <header className="@container relative isolate shrink-0 overflow-hidden rounded-2xl bg-linear-to-l from-[#112653] via-[#17459d] to-[#2854be] text-white shadow-sm">
      <svg
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 -z-10 size-full opacity-35 @[43rem]:opacity-85"
        viewBox="0 0 960 120"
        preserveAspectRatio="xMidYMid slice"
        fill="none"
      >
        <g stroke="#90d5ff" strokeWidth="1">
          {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map((i) => (
            <path
              key={i}
              opacity={0.28 - i * 0.017}
              transform={"translate(0 " + i * 6 + ")"}
              d="M-40 58 C160 -134 218 185 405 78 S695 28 786 132 S910 44 1020 15"
            />
          ))}
        </g>
        <g stroke="#81ddfa" opacity=".55">
          <path
            d="M297 -10 369 60 495 36 546 92 639 63 735 -8M369 60 454 132 495 36 542 -14M546 92 568 136M639 63 697 123"
            strokeWidth=".8"
          />
          {[
            [369, 60],
            [495, 36],
            [546, 92],
            [639, 63],
          ].map(([x, y]) => (
            <g key={x}>
              <circle cx={x} cy={y} r={8} fill="#60ccff" opacity=".24" />
              <circle cx={x} cy={y} r={3} fill="#c7ffff" />
            </g>
          ))}
        </g>
      </svg>
      <div className="flex flex-col gap-3 p-3.5 @[43rem]:flex-row @[43rem]:items-center @[43rem]:justify-between @[43rem]:gap-5 @[43rem]:px-6 @[43rem]:py-5">
        <div className="flex min-w-0 items-center gap-2.5 @[26rem]:gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-xl border border-white/25 bg-white/12 shadow-sm @[26rem]:size-12 @[26rem]:rounded-2xl">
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
              <div className="mt-0.5 flex min-w-0 items-center gap-2 wrap-anywhere text-xs leading-5 text-blue-100">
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

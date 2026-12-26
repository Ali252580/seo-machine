import { Link } from "@tanstack/react-router";
import {
  ArrowRight,
  ExternalLink,
  MessagesSquare,
  Network,
} from "lucide-react";
import { useProjectMarket } from "@/client/features/projects/useProjectMarket";
import { ContentMasthead } from "./ContentMasthead";

const action =
  "flex min-h-11 min-w-11 items-center justify-center gap-1.5 rounded-xl border border-white/25 bg-white/10 px-2.5 text-xs font-semibold text-white backdrop-blur-sm motion-safe:transition-colors hover:bg-white/20 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white";

export function ContentEditorHeader({
  projectId,
  targetPage,
  mode,
}: {
  projectId: string;
  targetPage?: string;
  mode?: "article" | "page";
}) {
  const project = useProjectMarket(projectId);
  const title = targetPage
    ? "بهبود صفحه"
    : mode === "article"
      ? "نگارش مقاله"
      : mode === "page"
        ? "نگارش صفحه"
        : "مقالات و صفحات خدمات";
  return (
    <ContentMasthead
      kind="articles"
      title={title}
      detail={
        project && (
          <bdi dir="auto" className="truncate">
            {project.domain || project.name}
          </bdi>
        )
      }
    >
      <nav
        aria-label="ابزارهای مرتبط با محتوا"
        className="flex flex-wrap items-center gap-2 *:grow @[43rem]:shrink-0"
      >
        {mode && (
          <Link
            to="/p/$projectId/content"
            params={{ projectId }}
            search={{ mode }}
            className={action}
          >
            <ArrowRight size={16} aria-hidden />
            <span className="hidden @[26rem]:inline">بازگشت به مقالات</span>
            <span className="@[26rem]:hidden">بازگشت</span>
          </Link>
        )}
        {targetPage && (
          <a
            href={targetPage}
            target="_blank"
            rel="noreferrer"
            aria-label="مشاهدهٔ صفحه"
            title="مشاهدهٔ صفحه"
            className={action}
          >
            <ExternalLink size={15} aria-hidden />
            <span className="hidden @[26rem]:inline">مشاهدهٔ صفحه</span>
          </a>
        )}
        <Link
          to="/p/$projectId/clusters"
          params={{ projectId }}
          aria-label="پیلار و کلاستر"
          title="پیلار و کلاستر"
          className={action}
        >
          <Network size={16} aria-hidden />
          <span className={mode ? "hidden @[52rem]:inline" : ""}>
            پیلار و کلاستر
          </span>
        </Link>
        <Link
          to="/p/$projectId/sam"
          params={{ projectId }}
          aria-label="دستیار سئو"
          title="دستیار سئو"
          className={action}
        >
          <MessagesSquare size={16} aria-hidden />
          <span className={mode ? "hidden @[52rem]:inline" : ""}>
            دستیار سئو
          </span>
        </Link>
      </nav>
    </ContentMasthead>
  );
}

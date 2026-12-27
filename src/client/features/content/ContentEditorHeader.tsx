import { Link } from "@tanstack/react-router";
import {
  ArrowRight,
  ExternalLink,
  MessagesSquare,
  Network,
} from "lucide-react";
import { useProjectMarket } from "@/client/features/projects/useProjectMarket";
import {
  WorkspaceTitle,
  headerAction,
} from "@/client/components/WorkspaceTitle";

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
    <WorkspaceTitle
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
            className={headerAction}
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
            className={headerAction}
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
          className={headerAction}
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
          className={headerAction}
        >
          <MessagesSquare size={16} aria-hidden />
          <span className={mode ? "hidden @[52rem]:inline" : ""}>
            دستیار سئو
          </span>
        </Link>
      </nav>
    </WorkspaceTitle>
  );
}

import { projectLabel } from "@/client/features/projects/projectLabels";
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
            {project.domain || projectLabel(project)}
          </bdi>
        )
      }
    >
      <nav
        aria-label="ابزارهای مرتبط با محتوا"
        className="grid grid-cols-2 gap-2 @max-[26rem]:[&>:last-child:nth-child(odd)]:col-span-2 @[26rem]:flex @[26rem]:flex-wrap items-center *:grow"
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
            <span>مشاهدهٔ صفحه</span>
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
          <span className="@[26rem]:text-xs">پیلار و کلاستر</span>
        </Link>
        <Link
          to="/p/$projectId/sam"
          params={{ projectId }}
          aria-label="دستیار سئو"
          title="دستیار سئو"
          className={headerAction}
        >
          <MessagesSquare size={16} aria-hidden />
          <span className="@[26rem]:text-xs">دستیار سئو</span>
        </Link>
      </nav>
    </WorkspaceTitle>
  );
}

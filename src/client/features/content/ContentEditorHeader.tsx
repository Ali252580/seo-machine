import { WorkspaceTitle } from "@/client/components/WorkspaceTitle";
import { Link } from "@tanstack/react-router";
import { MessagesSquare, Network } from "lucide-react";
import { useProjectMarket } from "@/client/features/projects/useProjectMarket";

export function ContentEditorHeader({
  projectId,
  targetPage,
}: {
  projectId: string;
  targetPage?: string;
}) {
  const project = useProjectMarket(projectId);
  return (
    <>
      <header className="flex min-w-0 flex-wrap items-center justify-between gap-2">
        <WorkspaceTitle
          kind="content"
          detail={
            project && (
              <span>
                <bdi>{project.name}</bdi>
                {project.domain && (
                  <>
                    {" "}
                    · <bdi>{project.domain}</bdi>
                  </>
                )}
              </span>
            )
          }
        >
          مقالات و صفحات خدمات
        </WorkspaceTitle>
        <nav
          aria-label="ابزارهای مرتبط با محتوا"
          className="flex max-w-full flex-wrap gap-1"
        >
          <Link
            to="/p/$projectId/clusters"
            params={{ projectId }}
            className="btn btn-sm btn-outline"
          >
            <Network size={15} aria-hidden="true" />
            پیلار و کلاستر
          </Link>
          <Link
            to="/p/$projectId/sam"
            params={{ projectId }}
            className="btn btn-outline btn-sm shrink-0"
          >
            <MessagesSquare size={15} aria-hidden="true" />
            دستیار سئو
          </Link>
        </nav>
      </header>
      {targetPage && (
        <aside className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-lg border border-info/25 bg-info/10 px-3 py-2 text-xs sm:text-sm">
          <span>پیش‌نویس بهبود صفحهٔ موجود</span>
          <a
            href={targetPage}
            target="_blank"
            rel="noreferrer"
            className="link"
            dir="ltr"
          >
            مشاهدهٔ صفحه
          </a>
        </aside>
      )}
    </>
  );
}

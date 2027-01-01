import { projectLabel } from "./projectLabels";
import { useProjectSwitcher } from "./useProjectSwitcher";
import { Link } from "@tanstack/react-router";
import {
  Check,
  ChevronsUpDown,
  FolderCog,
  Plus,
  Search,
  Settings,
} from "lucide-react";
import { CreateProjectModal } from "@/client/features/projects/CreateProjectModal";
export function ProjectSwitcher(
  props: Parameters<typeof useProjectSwitcher>[0],
) {
  const {
    activeProjectId,
    onCloseDrawer,
    creating,
    setCreating,
    open,
    query,
    setQuery,
    highlightIndex,
    setHighlightIndex,
    rootRef,
    triggerRef,
    searchInputRef,
    listRef,
    projectsQuery,
    projects,
    activeProject,
    showSearch,
    listId,
    filteredProjects,
    openPanel,
    closePanel,
    handleSelect,
    handleSearchKeyDown,
    handleTriggerKeyDown,
    handleRootKeyDown,
    handleRootBlur,
  } = useProjectSwitcher(props);
  return (
    <div
      ref={rootRef}
      onBlur={handleRootBlur}
      onKeyDown={handleRootKeyDown}
      // Hand-rolled positioning instead of daisyUI's .dropdown: its CSS also
      // shows the panel on :focus-within, which fights the controlled `open`
      // state (e.g. the panel would stay visible after closing while the
      // trigger still has focus).
      className="relative w-full"
    >
      <div className="flex items-stretch rounded-lg border border-base-300 bg-base-100">
        <button
          ref={triggerRef}
          type="button"
          aria-label="تغییر پروژه"
          aria-expanded={open}
          aria-haspopup="listbox"
          onClick={() => (open ? closePanel() : openPanel())}
          onKeyDown={handleTriggerKeyDown}
          className="flex min-h-11 min-w-0 flex-1 items-center justify-between gap-2 rounded-s-lg px-3 py-1.5 text-start transition-colors hover:bg-base-200"
        >
          <span className="flex min-w-0 flex-col">
            <span className="truncate text-sm font-medium text-base-content">
              {activeProject
                ? projectLabel(activeProject)
                : projectsQuery.isPending
                  ? "در حال دریافت پروژه‌ها…"
                  : "انتخاب پروژه"}
            </span>
            {activeProject?.domain ? (
              <span
                dir="ltr"
                className="truncate text-xs font-normal text-base-content/70"
              >
                {activeProject.domain}
              </span>
            ) : null}
          </span>
          <ChevronsUpDown className="size-3.5 shrink-0 text-base-content/40" />
        </button>
        {activeProject ? (
          <Link
            to="/p/$projectId/settings"
            params={{ projectId: activeProject.id }}
            aria-label="تنظیمات پروژه"
            title="تنظیمات پروژه"
            onClick={() => {
              closePanel();
              onCloseDrawer?.();
            }}
            className="flex shrink-0 items-center justify-center rounded-e-lg border-s border-base-300 px-2.5 text-base-content/60 transition-colors hover:bg-base-200 hover:text-base-content"
          >
            <Settings className="size-4" />
          </Link>
        ) : null}
      </div>

      {open ? (
        <div className="absolute left-0 right-0 top-full z-30 mt-1 max-h-[calc(100dvh-8rem)] overflow-y-auto overscroll-contain rounded-box border border-base-300 bg-base-100 shadow-lg">
          {projectsQuery.isError ? (
            <div role="alert" className="space-y-2 p-3 text-sm">
              <p>فهرست پروژه‌ها دریافت نشد.</p>
              <button
                type="button"
                className="btn btn-sm btn-outline"
                disabled={projectsQuery.isFetching}
                onClick={() => void projectsQuery.refetch()}
              >
                {projectsQuery.isFetching ? "در حال تلاش…" : "تلاش دوباره"}
              </button>
            </div>
          ) : projectsQuery.isPending ? (
            <p role="status" className="p-3 text-sm">
              در حال دریافت پروژه‌ها…
            </p>
          ) : projects.length === 0 ? (
            <p className="p-3 text-sm text-base-content/70">
              برای شروع، اولین پروژهٔ خود را بسازید.
            </p>
          ) : null}
          {showSearch ? (
            <div className="border-b border-base-300 p-2">
              <label className="input input-sm min-h-11 w-full">
                <Search className="size-3.5 shrink-0 text-base-content/40" />
                <input
                  ref={searchInputRef}
                  type="text"
                  role="combobox"
                  aria-expanded={open}
                  aria-autocomplete="list"
                  value={query}
                  placeholder="جست‌وجوی پروژه…"
                  aria-label="فیلتر پروژه‌ها"
                  aria-controls={listId}
                  aria-activedescendant={
                    filteredProjects[highlightIndex]
                      ? `${listId}-option-${filteredProjects[highlightIndex].id}`
                      : undefined
                  }
                  className="grow"
                  onChange={(event) => {
                    setQuery(event.target.value);
                    setHighlightIndex(0);
                  }}
                  onKeyDown={handleSearchKeyDown}
                />
              </label>
            </div>
          ) : null}

          {projects.length > 0 ? (
            // Long project lists scroll inside the dropdown; without the cap the
            // menu grows past the viewport and the footer becomes unreachable.
            // flex-nowrap because daisyUI menus wrap into columns by default.
            <ul
              ref={listRef}
              id={listId}
              onKeyDown={(event) => {
                if (
                  !["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)
                )
                  return;
                const buttons = Array.from(
                  event.currentTarget.querySelectorAll<HTMLButtonElement>(
                    '[role="option"]',
                  ),
                );
                if (!buttons.length) return;
                event.preventDefault();
                const index = buttons.findIndex(
                  (item) => item === document.activeElement,
                );
                const next =
                  event.key === "Home"
                    ? 0
                    : event.key === "End"
                      ? buttons.length - 1
                      : Math.max(
                          0,
                          Math.min(
                            buttons.length - 1,
                            index + (event.key === "ArrowDown" ? 1 : -1),
                          ),
                        );
                setHighlightIndex(next);
                buttons[next]?.focus();
              }}
              role="listbox"
              aria-label="پروژه‌ها"
              className="menu max-h-[min(60vh,21rem)] w-full flex-nowrap overflow-y-auto p-2"
            >
              {filteredProjects.map((project, index) => {
                const isActive = project.id === activeProjectId;
                const isHighlighted = showSearch && index === highlightIndex;
                return (
                  <li key={project.id} role="presentation">
                    <button
                      type="button"
                      id={`${listId}-option-${project.id}`}
                      role="option"
                      aria-selected={isActive}
                      data-highlighted={isHighlighted || undefined}
                      onClick={() => handleSelect(project)}
                      onMouseEnter={
                        showSearch ? () => setHighlightIndex(index) : undefined
                      }
                      className={
                        isActive ? "active" : isHighlighted ? "bg-base-200" : ""
                      }
                    >
                      <span className="flex min-w-0 flex-1 flex-col">
                        <span className="truncate">
                          {projectLabel(project)}
                        </span>
                        {project.domain ? (
                          <span
                            dir="ltr"
                            className="truncate text-xs text-base-content/70"
                          >
                            {project.domain}
                          </span>
                        ) : null}
                      </span>
                      {isActive ? (
                        <Check className="size-4 shrink-0 text-primary" />
                      ) : null}
                    </button>
                  </li>
                );
              })}
              {filteredProjects.length === 0 ? (
                <li className="menu-disabled">
                  <span className="text-base-content/50">
                    پروژه‌ای برای «{query.trim()}» پیدا نشد
                  </span>
                </li>
              ) : null}
            </ul>
          ) : null}

          <ul
            className={`menu w-full shrink-0 p-2 ${
              projects.length > 0 ? "border-t border-base-300" : ""
            }`}
          >
            <li>
              <button
                type="button"
                onClick={() => {
                  closePanel();
                  // Deliberately leave the mobile drawer open: the modal is
                  // rendered inside it, so closing the drawer would unmount the
                  // modal. The drawer closes when the modal does.
                  setCreating(true);
                }}
              >
                <Plus className="size-4" />
                پروژهٔ جدید
              </button>
            </li>
            <li>
              <Link
                to="/projects"
                onClick={() => {
                  closePanel();
                  onCloseDrawer?.();
                }}
              >
                <FolderCog className="size-4" />
                مدیریت پروژه‌ها
              </Link>
            </li>
          </ul>
        </div>
      ) : null}

      {creating ? (
        <CreateProjectModal
          onClose={() => {
            setCreating(false);
            onCloseDrawer?.();
          }}
        />
      ) : null}
    </div>
  );
}

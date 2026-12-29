import { matchesFilter } from "@/client/lib/text-filter";
import * as React from "react";
import { useRouter } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { findLast } from "remeda";
import { getProjects } from "@/serverFunctions/projects";
import { setLastProjectId } from "@/client/lib/active-project";
import type { ProjectSummary } from "./types";

// Below this many projects the plain list is faster to scan than a search box.
const SEARCH_THRESHOLD = 8;

export function useProjectSwitcher({
  activeProjectId,
  onCloseDrawer,
}: {
  activeProjectId: string | null;
  // Mobile sidebar passes this so switching / navigating away also closes the
  // drawer overlay.
  onCloseDrawer?: () => void;
}) {
  // Matches are read off router.state at click time; subscribing via
  // useMatches() would re-render the whole sidebar on every route change for
  // a value only a click needs.
  const router = useRouter();
  const [creating, setCreating] = React.useState(false);
  // Controlled open state rather than daisyUI's CSS focus-within dropdown:
  // focus-within can't guarantee the search input ends up focused on open
  // (Safari never focuses buttons on click, and moving focus into the panel
  // is exactly what a combobox needs).
  const [open, setOpen] = React.useState(false);
  const [query, setQuery] = React.useState("");
  const [highlightIndex, setHighlightIndex] = React.useState(0);
  const rootRef = React.useRef<HTMLDivElement>(null);
  const triggerRef = React.useRef<HTMLButtonElement>(null);
  const searchInputRef = React.useRef<HTMLInputElement>(null);
  const listRef = React.useRef<HTMLUListElement>(null);

  const projectsQuery = useQuery({
    queryKey: ["projects"],
    queryFn: () => getProjects(),
  });
  const projects = projectsQuery.data ?? [];
  const activeProject =
    projects.find((project) => project.id === activeProjectId) ?? null;

  const showSearch = projects.length >= SEARCH_THRESHOLD;
  const listId = React.useId();
  const filteredProjects = query.trim()
    ? projects.filter((project) =>
        matchesFilter(query, project.name, project.domain ?? ""),
      )
    : projects;

  const openPanel = () => {
    setQuery("");
    setHighlightIndex(0);
    setOpen(true);
  };

  const closePanel = () => {
    setOpen(false);
    setQuery("");
  };

  // Opening the panel puts the caret straight in the search box, so
  // click → type → Enter selects a project with no extra step. Touch devices
  // are skipped: autofocus would pop the keyboard over the list.
  React.useEffect(() => {
    if (!open) return;
    if (!showSearch) {
      (
        listRef.current?.querySelector<HTMLButtonElement>(
          '[aria-selected="true"]',
        ) ?? listRef.current?.querySelector("button")
      )?.focus({ preventScroll: true });
      return;
    }
    if (window.matchMedia("(pointer: coarse)").matches) return;
    searchInputRef.current?.focus();
  }, [open, showSearch]);

  const handleSelect = (project: ProjectSummary) => {
    closePanel();
    triggerRef.current?.focus({ preventScroll: true });
    onCloseDrawer?.();
    if (project.id === activeProjectId) return;
    setLastProjectId(project.id);
    // Stay on the current page in the new project: the deepest matched route
    // whose path's only dynamic segment is the project id. Deeper routes (a
    // rank tracker, an audit result) reference entities owned by the old
    // project, so they fall back to their section. Filtering on the path
    // template rather than match.params matters: the router gives every match
    // the location's full param set, so params can't tell layers apart.
    const stayable = findLast(
      router.state.matches,
      (match) =>
        match.fullPath.includes("$projectId") &&
        match.fullPath
          .split("/")
          .every(
            (segment) => !segment.startsWith("$") || segment === "$projectId",
          ),
    );
    // Navigating by href keeps typed-route generics out of a dynamic target
    // while still running search validation; search params are deliberately
    // not carried over — filters and session ids belong to the old project.
    const template = stayable?.fullPath ?? "/p/$projectId";
    void router.navigate({
      href: template.split("$projectId").join(project.id).replace(/\/$/, ""),
    });
  };

  const moveHighlight = (delta: number) => {
    setHighlightIndex((index) => {
      const next = index + delta;
      if (next < 0) return 0;
      if (next > filteredProjects.length - 1)
        return filteredProjects.length - 1;
      return next;
    });
  };

  const handleSearchKeyDown = (event: React.KeyboardEvent) => {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      moveHighlight(1);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      moveHighlight(-1);
    } else if (event.key === "Enter") {
      event.preventDefault();
      const project = filteredProjects[highlightIndex] ?? filteredProjects[0];
      if (project) handleSelect(project);
    }
    // Escape is handled once at the root so it also works from the project
    // list and footer buttons.
  };

  // Type-ahead fallback on the trigger: if the user types while focus is
  // still on the trigger (touch skips autofocus; focus can also stay here
  // between open and the focus effect), open the panel and route the
  // keystroke into the search box instead of dropping it. Deliberately not
  // on the wrapper — that would also swallow keystrokes bubbling from the
  // menu items and the create-project modal rendered inside it.
  const handleTriggerKeyDown = (event: React.KeyboardEvent) => {
    if (!showSearch) {
      if (!open && event.key === "ArrowDown") {
        event.preventDefault();
        openPanel();
      }
      return;
    }
    if (event.key === " ") return;
    const isCharacter =
      event.key.length === 1 &&
      !event.metaKey &&
      !event.ctrlKey &&
      !event.altKey;
    if (isCharacter || event.key === "Backspace") {
      event.preventDefault();
      if (!open) setOpen(true);
      setQuery((current) =>
        isCharacter ? current + event.key : current.slice(0, -1),
      );
      setHighlightIndex(0);
      searchInputRef.current?.focus();
    } else if (!open && event.key === "ArrowDown") {
      event.preventDefault();
      openPanel();
    } else if (open && ["ArrowDown", "ArrowUp", "Enter"].includes(event.key)) {
      handleSearchKeyDown(event);
    }
  };

  // Escape closes the panel from anywhere inside the switcher — trigger,
  // search box, project list, or footer. When the create-project modal is up
  // the panel is already closed, so this never swallows the modal's own
  // Escape handling.
  const handleRootKeyDown = (event: React.KeyboardEvent) => {
    if (event.key !== "Escape" || !open) return;
    event.preventDefault();
    closePanel();
    triggerRef.current?.focus();
  };

  // Close on clicks outside the switcher. Focus loss alone isn't used for
  // this (clicking a non-focusable spot inside the panel blurs to <body>),
  // so pointerdown containment is the single source of truth for "outside".
  React.useEffect(() => {
    if (!open) return;
    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target;
      if (!(target instanceof Node) || !rootRef.current?.contains(target)) {
        closePanel();
      }
    };
    document.addEventListener("pointerdown", handlePointerDown);
    return () => document.removeEventListener("pointerdown", handlePointerDown);
  }, [open]);

  // Also close when keyboard focus tabs out of the switcher entirely.
  const handleRootBlur = (event: React.FocusEvent) => {
    if (!open) return;
    const next = event.relatedTarget;
    if (next instanceof Node && !rootRef.current?.contains(next)) closePanel();
  };

  // Keep the keyboard highlight visible while arrowing through a scrolled
  // list.
  React.useEffect(() => {
    const highlighted = listRef.current?.querySelector(
      '[data-highlighted="true"]',
    );
    highlighted?.scrollIntoView({ block: "nearest" });
  }, [highlightIndex]);

  return {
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
  } as const;
}

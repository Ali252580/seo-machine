// The URL, not shared browser storage, owns the selection for this tab.
export function selectedSkillsProject(
  search: string,
  projects: readonly { id: string }[] | undefined,
) {
  const ids = new URLSearchParams(search).getAll("projectId");
  if (ids.length !== 1 || !ids[0]) return null;
  return projects?.find((p) => p.id === ids[0])?.id ?? null;
}

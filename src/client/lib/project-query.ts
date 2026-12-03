/** Retain paginated data only while the current project stays the same. */
export function keepPreviousProjectData<T>(
  projectId: string,
  previous: T | undefined,
  previousQuery: { queryKey: readonly unknown[] } | undefined,
): T | undefined {
  return previousQuery?.queryKey[1] === projectId ? previous : undefined;
}

export const projectLandingKey = (userId?: string) =>
  ["projectLanding", userId] as const;

export function selectLandingProjectId(
  projects: readonly { id: string }[],
  savedProjectId: string | null,
  browserProjectId: string | null,
): string | undefined {
  return (
    projects.find((project) => project.id === savedProjectId)?.id ??
    projects.find((project) => project.id === browserProjectId)?.id ??
    projects[0]?.id
  );
}

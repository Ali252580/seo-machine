export function enabledForProject(
  flag: string | undefined,
  projectId?: string,
) {
  return flag === "true" || (!!projectId && flag === "project:" + projectId);
}

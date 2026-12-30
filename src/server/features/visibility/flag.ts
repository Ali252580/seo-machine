export function enabledForProject(
  flag: string | undefined,
  projectId?: string,
) {
  if (flag === undefined || flag.trim() === "") return !!projectId;
  return flag === "true" || (!!projectId && flag === "project:" + projectId);
}

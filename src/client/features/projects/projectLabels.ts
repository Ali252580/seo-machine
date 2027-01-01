import { matchesFilter } from "@/client/lib/text-filter";

type Project = { name: string; domain?: string | null };
export function projectLabel(project: Project) {
  return project.name === "Default" ? "پیش‌فرض" : project.name;
}
export function projectQuery(value: string) {
  const query = value.trim();
  if (!/^(?:https?:\/\/|www\.)/i.test(query)) return query;
  try {
    const url = new URL(/^www\./i.test(query) ? "https://" + query : query);
    return url.hostname.replace(/^www\./i, "");
  } catch {
    return query;
  }
}
export function matchesProject(project: Project, query: string) {
  return matchesFilter(
    query,
    projectLabel(project),
    project.name,
    project.domain ?? "",
  );
}

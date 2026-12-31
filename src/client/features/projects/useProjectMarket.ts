import { useQuery } from "@tanstack/react-query";
import { getProjects } from "@/serverFunctions/projects";
import type { ProjectSummary } from "./types";

/** The current project, or undefined until the projects query resolves. */
export function useProjectMarket(
  projectId: string | null,
): ProjectSummary | undefined {
  return useProjectMarketQuery(projectId).data;
}

export function useProjectMarketQuery(projectId: string | null) {
  return useQuery({
    queryKey: ["projects"],
    enabled: Boolean(projectId),
    queryFn: () => getProjects(),
    select: (projects) => projects.find((project) => project.id === projectId),
  });
}

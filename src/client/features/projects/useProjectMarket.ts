import { useQuery } from "@tanstack/react-query";
import { getProjects } from "@/serverFunctions/projects";
import type { ProjectSummary } from "./types";

/** The current project, or undefined until the projects query resolves. */
export function useProjectMarket(
  projectId: string,
): ProjectSummary | undefined {
  return useProjectMarketQuery(projectId).data;
}

export function useProjectMarketQuery(projectId: string) {
  return useQuery({
    queryKey: ["projects"],
    queryFn: () => getProjects(),
    select: (projects) => projects.find((project) => project.id === projectId),
  });
}

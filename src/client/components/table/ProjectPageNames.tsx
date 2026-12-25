import { useCallback, useMemo, useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { getProjectPageNames } from "@/serverFunctions/contentClusters";
import { PageNames } from "./PageName";
export function ProjectPageNames({
  projectId,
  children,
}: {
  projectId: string;
  children: ReactNode;
}) {
  const [needed, setNeeded] = useState(false);
  const request = useCallback(() => setNeeded(true), []);
  const { data } = useQuery({
    queryKey: ["projectPageNames", projectId],
    queryFn: () => getProjectPageNames({ data: { projectId } }),
    enabled: needed,
    staleTime: 5 * 60 * 1000,
    retry: false,
  });
  const value = useMemo(
    () => ({ lookup: new Map(data?.map((r) => [r.key, r.title])), request }),
    [data, request],
  );
  return <PageNames.Provider value={value}>{children}</PageNames.Provider>;
}

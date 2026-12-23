import { createServerFn } from "@tanstack/react-start";
import { requireProjectContext } from "@/serverFunctions/middleware";
import { getProjectContextSchema } from "@/types/schemas/projectContext";
import { monitorProject } from "@/server/features/gsc/searchMonitor";

export const getSearchMonitor = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(getProjectContextSchema)
  .handler(async ({ context }) => monitorProject(context.projectId));

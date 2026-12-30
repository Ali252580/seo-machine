import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireProjectContext } from "./middleware";
import { pageRegistry } from "@/server/features/content/pageRegistry";
export const getRegistry = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(z.object({ projectId: z.string().min(1) }))
  .handler(({ context }) =>
    pageRegistry(context.projectId, context.project.domain ?? ""),
  );

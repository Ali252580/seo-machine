import { z } from "zod";
import { createServerFn } from "@tanstack/react-start";
import { requireProjectContext } from "./middleware";
import { requireOrgPermission } from "@/server/auth/org-gate";
import { articleOptions, optionsError } from "@/shared/articleOptions";
import { writingDefaults } from "@/db/writingJournal";
const request = z.object({ projectId: z.string().uuid() });
export const getWritingDefaults = createServerFn({ method: "GET" })
  .middleware(requireProjectContext)
  .validator(request)
  .handler(async ({ context }) => writingDefaults(context));
export const saveWritingDefaults = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(
    request.extend({
      settings: articleOptions.refine((o) => !optionsError(o)),
    }),
  )
  .handler(async ({ context, data }) => {
    requireOrgPermission(context, { integration: ["manage"] });
    return writingDefaults(context, data.settings);
  });

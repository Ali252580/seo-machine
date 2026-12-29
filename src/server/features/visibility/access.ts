import { AppError } from "@/server/lib/errors";
import { getOptionalEnvValue } from "@/server/lib/runtime-env";
import { checkScope } from "../accountPolicy";
import { hasOrgPermission } from "@/lib/org-permissions";
import { enabledForProject } from "./flag";
export type Access = { projectId?: string; role: string; blocked?: string[] };
export function authorize(c: Access, flag: string | undefined, write = false) {
  checkScope(c.blocked, "ai-visibility");
  const manage = hasOrgPermission(c.role, { integration: ["manage"] });
  if (
    !enabledForProject(flag, c.projectId) ||
    (!manage && (write || !c.role.split(",").includes("member")))
  )
    throw new AppError("FORBIDDEN");
  return manage;
}
export async function permission(c: Access, write = false) {
  return authorize(c, await getOptionalEnvValue("AI_VISIBILITY"), write);
}

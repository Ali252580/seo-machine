import { proposeBrand } from "@/server/features/visibility/proposeBrand";
import { filtersSchema } from "@/shared/visibility/filters";
import { createServerFn } from "@tanstack/react-start";
import { requireProjectContext } from "./middleware";
import { permission } from "@/server/features/visibility/access";
import { z } from "zod";
const base = z.object({ projectId: z.string().min(1) });
export const visibilityEnabled = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(base)
  .handler(async ({ context }) => {
    return permission(context).then(
      () => true,
      () => false,
    );
  });

import { resolve } from "@/server/features/visibility/scope";
import { current, save, suggestions } from "@/server/features/visibility/store";
import { profileSchema } from "@/shared/visibility/profile";
export const visibilityProfile = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(base)
  .handler(async ({ context }) => {
    const c = await resolve(context);
    const saved = await current(c);
    return {
      host: c.host,
      manage: c.manage,
      current: saved,
      suggestions: await suggestions(c),
    };
  });
export const visibilityProposal = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(base)
  .handler(async ({ context }) => proposeBrand(await resolve(context, true)));
export const saveVisibility = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(
    base.extend({
      profile: profileSchema,
      expected: z.number().int().nonnegative(),
    }),
  )
  .handler(async ({ context, data }) =>
    save(await resolve(context, true), data.profile, data.expected),
  );

import { preview, report, run } from "@/server/features/visibility/audits";
export const previewVisibility = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(base)
  .handler(async ({ context }) => preview(await resolve(context)));
export const readVisibility = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(base.extend({ id: z.string() }))
  .handler(async ({ context, data }) =>
    report(await resolve(context), data.id),
  );
export const runVisibility = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(
    base.extend({
      id: z.string(),
      profileId: z.string(),
      key: z.string().uuid(),
    }),
  )
  .handler(async ({ context, data }) =>
    run(await resolve(context, true), data.id, data.profileId, data.key),
  );

import { tools } from "@/server/features/visibility/tools";
export const visibilityTools = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(base.extend({ id: z.string() }))
  .handler(async ({ context, data }) =>
    tools(await resolve(context, true), data.id),
  );

import { exportReport } from "@/server/features/visibility/export";
export const exportVisibility = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(
    base.extend({
      id: z.string(),
      filters: filtersSchema,
    }),
  )
  .handler(async ({ context, data }) =>
    exportReport(await resolve(context, true), data.id, data.filters),
  );

const identityRef = base.extend({
  id: z.string().min(1),
  profileId: z.string().min(1),
});
export const readIdentityHistory = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(identityRef)
  .handler(async ({ context, data }) => {
    const { identityHistory } =
      await import("@/server/features/visibility/identityHistory");
    return identityHistory(await resolve(context), data.id, data.profileId);
  });
export const checkIdentityPage = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(identityRef.extend({ url: z.string().max(2048) }))
  .handler(async ({ context, data }) => {
    const { recheck } =
      await import("@/server/features/visibility/identityHistory");
    return recheck(
      await resolve(context, true),
      data.id,
      data.profileId,
      data.url,
    );
  });

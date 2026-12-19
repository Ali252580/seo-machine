import { useMutation, useQueryClient } from "@tanstack/react-query";
import { advanceKeywordPlan } from "@/serverFunctions/keywordPlans";
import type { KeywordPlan } from "@/shared/keywordPlan";
import type { ExecutionAction } from "@/shared/keywordExecution";

export type ExecutionRef = { id: string; createdAt: string; revision: number };
export function executionRef(plan: KeywordPlan): ExecutionRef {
  return {
    id: plan.id,
    createdAt: plan.createdAt,
    revision: plan.execution?.revision ?? 0,
  };
}
export function reviewRequest(projectId: string, ref: ExecutionRef) {
  return [
    "approvedTopicReview",
    projectId,
    ref.id,
    ref.createdAt,
    ref.revision,
  ];
}
export function useKeywordExecution(projectId: string, ref: ExecutionRef) {
  const client = useQueryClient();
  return useMutation({
    retry: false,
    mutationFn: async (action: ExecutionAction) => {
      const result = await advanceKeywordPlan({
        data: { projectId, ...ref, action },
      });
      if (result.status !== "ok") throw new Error(result.status);
      return result.plan;
    },
    onSettled: async () => {
      await Promise.all([
        client.invalidateQueries({ queryKey: ["keywordPlans", projectId] }),
        client.invalidateQueries({ queryKey: ["contentClusters", projectId] }),
      ]);
    },
  });
}
export function executionError(error: Error | null) {
  if (!error) return "";
  if (error.message === "stale")
    return "وضعیت این برنامه تغییر کرده است. آخرین مرحله را دوباره بررسی کنید.";
  if (error.message === "invalid")
    return "مرحله یا صفحهٔ هدف دیگر معتبر نیست. برنامه و پیش‌نویس را دوباره بررسی کنید.";
  return "ثبت مرحله تأیید نشد. وضعیت برنامه را دوباره دریافت کنید.";
}

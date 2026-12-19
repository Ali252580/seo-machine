import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { getStandardErrorMessage } from "@/client/lib/error-messages";
import { captureClientEvent } from "@/client/lib/posthog";
import {
  refreshSavedKeywordMetrics,
  removeSavedKeywords,
  updateSavedKeywordTags,
} from "@/serverFunctions/keywords";

export function useSavedKeywordActions(
  projectId: string,
  clearSelection: () => void,
) {
  const queryClient = useQueryClient();
  const [removeError, setRemoveError] = useState<string | null>(null);
  const [showConfirm, setShowConfirm] = useState(false);
  const [showTagModal, setShowTagModal] = useState(false);

  const invalidateSavedKeywords = () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: ["savedKeywords", projectId] }),
      queryClient.invalidateQueries({
        queryKey: ["articleKeywords", projectId],
      }),
    ]);

  const removeMutation = useMutation({
    mutationFn: (savedKeywordIds: string[]) =>
      removeSavedKeywords({ data: { projectId, savedKeywordIds } }),
    onSuccess: (result) => {
      clearSelection();
      setShowConfirm(false);
      setRemoveError(null);
      void invalidateSavedKeywords();
      captureClientEvent("saved_keywords:bulk_remove", {
        count: result.deletedCount,
      });
      toast.success(
        `${result.deletedCount.toLocaleString("fa-IR")} کلمه حذف شد.`,
      );
    },
    onError: (error) => {
      setRemoveError(getStandardErrorMessage(error, "حذف کلمات انجام نشد."));
    },
  });

  const tagMutation = useMutation({
    mutationFn: (input: {
      savedKeywordIds: string[];
      addTags?: string[];
      removeTagIds?: string[];
    }) =>
      updateSavedKeywordTags({
        data: {
          projectId,
          savedKeywordIds: input.savedKeywordIds,
          addTags: input.addTags,
          removeTagIds: input.removeTagIds,
        },
      }),
    onSuccess: (result) => {
      clearSelection();
      setShowTagModal(false);
      void invalidateSavedKeywords();
      toast.success(
        `برچسب‌های ${result.taggedCount.toLocaleString("fa-IR")} کلمه به‌روز شد.`,
      );
    },
    onError: (error) => {
      toast.error(
        getStandardErrorMessage(error, "به‌روزرسانی برچسب‌ها انجام نشد."),
      );
    },
  });

  const refreshMetricsMutation = useMutation({
    mutationFn: () => refreshSavedKeywordMetrics({ data: { projectId } }),
    onSuccess: (result) => {
      void invalidateSavedKeywords();
      toast.success(
        `آمار ${result.updated.toLocaleString("fa-IR")} کلمه به‌روز شد.`,
      );
    },
    onError: (error) => {
      toast.error(
        getStandardErrorMessage(error, "به‌روزرسانی آمار کلمات انجام نشد."),
      );
    },
  });

  return {
    removeError,
    showConfirm,
    setShowConfirm,
    showTagModal,
    setShowTagModal,
    removeMutation,
    tagMutation,
    refreshMetricsMutation,
  };
}
